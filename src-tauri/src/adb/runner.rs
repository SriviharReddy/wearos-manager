use super::find_adb_path;
use std::process::Stdio;
use std::time::Duration;
use tokio::process::Command;
use tokio::time::timeout;

pub const DEFAULT_ADB_TIMEOUT_SECS: u64 = 45;
pub const QUICK_ADB_TIMEOUT_SECS: u64 = 15;
pub const LONG_ADB_TIMEOUT_SECS: u64 = 600;

/// Single-quotes a string safely for POSIX `/system/bin/sh` execution on Android.
pub fn shell_quote(arg: &str) -> String {
    format!("'{}'", arg.replace('\'', "'\"'\"'"))
}

/// Validates an Android application package name to prevent shell/path injection.
pub fn validate_package_name(pkg: &str) -> Result<(), String> {
    let trimmed = pkg.trim();
    if trimmed.is_empty() || trimmed.len() > 255 {
        return Err(format!("Invalid package name: '{}'", pkg));
    }
    let valid_chars = trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.');
    let valid_segments = trimmed.split('.').all(|seg| {
        !seg.is_empty()
            && seg
                .chars()
                .next()
                .is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
    });
    if !valid_chars || !valid_segments || !trimmed.contains('.') {
        return Err(format!("Invalid package name: '{}'", pkg));
    }
    Ok(())
}

/// Validates and normalizes a remote Android path (must be absolute and free of NUL/control chars).
pub fn validate_remote_path(path: &str) -> Result<String, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Remote path cannot be empty".to_string());
    }
    if trimmed.chars().any(|c| c == '\0' || c == '\n' || c == '\r') {
        return Err("Remote path contains invalid control characters".to_string());
    }
    if !trimmed.starts_with('/') {
        return Err(format!("Remote path must be absolute: '{}'", trimmed));
    }
    Ok(trimmed.to_string())
}

/// Returns true for root/system mount points that must never be recursively deleted.
pub fn is_protected_remote_path(path: &str) -> bool {
    let normalized = path.trim().trim_end_matches('/');
    if normalized.is_empty() {
        return true;
    }
    matches!(
        normalized,
        "/"
            | "/sdcard"
            | "/storage"
            | "/storage/emulated"
            | "/storage/emulated/0"
            | "/mnt"
            | "/system"
            | "/system_ext"
            | "/vendor"
            | "/product"
            | "/data"
            | "/apex"
            | "/odm"
            | "/oem"
            | "/etc"
            | "/proc"
            | "/sys"
            | "/dev"
            | "/boot"
            | "/recovery"
    )
}

/// Builds a configured `adb` tokio Command with hidden console window on Windows and kill_on_drop.
fn build_adb_command(args: &[&str]) -> Command {
    let adb = find_adb_path();
    let mut cmd = Command::new(adb);
    cmd.args(args);
    cmd.stdout(Stdio::piped());
    cmd.stderr(Stdio::piped());
    cmd.kill_on_drop(true);

    // Create process without popping console window on Windows
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    cmd
}

/// Run a general ADB command with an explicit timeout.
pub async fn run_adb_with_timeout(args: &[&str], timeout_secs: u64) -> Result<String, String> {
    let mut cmd = build_adb_command(args);
    match timeout(Duration::from_secs(timeout_secs), cmd.output()).await {
        Ok(Ok(output)) => {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            if output.status.success() {
                Ok(stdout)
            } else {
                let err_msg = if !stderr.trim().is_empty() {
                    stderr.trim().to_string()
                } else if !stdout.trim().is_empty() {
                    stdout.trim().to_string()
                } else {
                    format!("ADB exited with code: {:?}", output.status.code())
                };
                Err(err_msg)
            }
        }
        Ok(Err(e)) => Err(format!("Failed to execute adb: {}", e)),
        Err(_) => Err(format!(
            "ADB command timed out after {} seconds",
            timeout_secs
        )),
    }
}

/// Run a general ADB command (without specific device serial)
pub async fn run_adb(args: &[&str]) -> Result<String, String> {
    run_adb_with_timeout(args, DEFAULT_ADB_TIMEOUT_SECS).await
}

/// Run an ADB command targeted at a specific device serial with an explicit timeout.
pub async fn run_adb_device_with_timeout(
    serial: &str,
    args: &[&str],
    timeout_secs: u64,
) -> Result<String, String> {
    let mut full_args = Vec::with_capacity(args.len() + 2);
    full_args.push("-s");
    full_args.push(serial);
    full_args.extend_from_slice(args);
    run_adb_with_timeout(&full_args, timeout_secs).await
}

/// Run an ADB command targeted at a specific device serial
pub async fn run_adb_device(serial: &str, args: &[&str]) -> Result<String, String> {
    run_adb_device_with_timeout(serial, args, DEFAULT_ADB_TIMEOUT_SECS).await
}

/// Run an ADB shell command string targeted at a specific device serial with an explicit timeout.
/// Callers MUST quote any dynamic arguments with [`shell_quote`] or prefer [`run_adb_shell_args`].
pub async fn run_adb_shell_with_timeout(
    serial: &str,
    shell_cmd: &str,
    timeout_secs: u64,
) -> Result<String, String> {
    run_adb_device_with_timeout(serial, &["shell", shell_cmd], timeout_secs).await
}

/// Run an ADB shell command where every argument is POSIX single-quoted against injection.
pub async fn run_adb_shell_args(serial: &str, args: &[&str]) -> Result<String, String> {
    run_adb_shell_args_with_timeout(serial, args, DEFAULT_ADB_TIMEOUT_SECS).await
}

/// Run an ADB shell command with POSIX single-quoted args and an explicit timeout.
pub async fn run_adb_shell_args_with_timeout(
    serial: &str,
    args: &[&str],
    timeout_secs: u64,
) -> Result<String, String> {
    let quoted = args
        .iter()
        .map(|a| shell_quote(a))
        .collect::<Vec<_>>()
        .join(" ");
    run_adb_shell_with_timeout(serial, &quoted, timeout_secs).await
}

/// Run an ADB command and return raw stdout bytes (for screencap / binary pull)
pub async fn run_adb_raw(serial: &str, args: &[&str]) -> Result<Vec<u8>, String> {
    let mut full_args = Vec::with_capacity(args.len() + 2);
    full_args.push("-s");
    full_args.push(serial);
    full_args.extend_from_slice(args);
    let mut cmd = build_adb_command(&full_args);

    match timeout(Duration::from_secs(DEFAULT_ADB_TIMEOUT_SECS), cmd.output()).await {
        Ok(Ok(output)) => {
            if output.status.success() {
                Ok(output.stdout)
            } else {
                let stderr = String::from_utf8_lossy(&output.stderr).to_string();
                Err(stderr.trim().to_string())
            }
        }
        Ok(Err(e)) => Err(format!("Failed to execute adb: {}", e)),
        Err(_) => Err(format!(
            "ADB command timed out after {} seconds",
            DEFAULT_ADB_TIMEOUT_SECS
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_shell_quote() {
        assert_eq!(shell_quote("hello"), "'hello'");
        assert_eq!(shell_quote("hello world"), "'hello world'");
        assert_eq!(shell_quote("$(reboot)"), "'$(reboot)'");
        assert_eq!(shell_quote("a'b"), "'a'\"'\"'b'");
    }

    #[test]
    fn test_validate_package_name() {
        assert!(validate_package_name("com.example.app").is_ok());
        assert!(validate_package_name("com.samsung.wear_os.app2").is_ok());
        assert!(validate_package_name("com.example.app; rm -rf /").is_err());
        assert!(validate_package_name("../evil").is_err());
        assert!(validate_package_name("nodot").is_err());
        assert!(validate_package_name("").is_err());
        assert!(validate_package_name("com..double").is_err());
    }

    #[test]
    fn test_validate_remote_path_and_protected() {
        assert_eq!(validate_remote_path(" /sdcard/Download ").unwrap(), "/sdcard/Download");
        assert!(validate_remote_path("relative/path").is_err());
        assert!(validate_remote_path("/sdcard/bad\npath").is_err());
        assert!(is_protected_remote_path("/"));
        assert!(is_protected_remote_path("/sdcard"));
        assert!(is_protected_remote_path("/sdcard/"));
        assert!(is_protected_remote_path("/system"));
        assert!(!is_protected_remote_path("/sdcard/Download/test.txt"));
    }
}
