use super::runner::{
    run_adb_device_with_timeout, run_adb_shell_args, validate_package_name, LONG_ADB_TIMEOUT_SECS,
};
use super::PackageInfo;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BundledApk {
    pub name: String,
    pub file_name: String,
    pub path: String,
    pub size_bytes: u64,
}

fn is_system_path(apk_path: &str) -> bool {
    const SYSTEM_PREFIXES: &[&str] = &[
        "/system/",
        "/system_ext/",
        "/product/",
        "/vendor/",
        "/apex/",
        "/odm/",
        "/oem/",
    ];
    SYSTEM_PREFIXES.iter().any(|p| apk_path.starts_with(p))
}

/// Parses `pm list packages -f`, `-i`, and `-d` outputs into filtered `PackageInfo` items.
pub fn parse_packages_output(
    list_output: &str,
    installer_output: &str,
    disabled_output: &str,
    filter: &str,
) -> Vec<PackageInfo> {
    let mut play_store_packages = HashSet::new();
    for line in installer_output.lines() {
        let line = line.trim();
        // format: package:com.example.app  installer=com.android.vending
        if let Some(pkg_part) = line.strip_prefix("package:") {
            if let Some((pkg_name, installer)) = pkg_part.split_once("installer=") {
                if installer.trim() == "com.android.vending" {
                    play_store_packages.insert(pkg_name.trim().to_string());
                }
            }
        }
    }

    let mut disabled_packages = HashSet::new();
    for line in disabled_output.lines() {
        if let Some(pkg) = line.trim().strip_prefix("package:") {
            disabled_packages.insert(pkg.trim().to_string());
        }
    }

    let mut packages = Vec::new();
    for line in list_output.lines() {
        let line = line.trim();
        let Some(content) = line.strip_prefix("package:") else {
            continue;
        };

        // format: /data/app/~~.../base.apk=com.example.app
        let (apk_path, package_name) = if let Some((path_str, pkg_str)) = content.rsplit_once('=') {
            (Some(path_str.to_string()), pkg_str.to_string())
        } else {
            (None, content.to_string())
        };

        if package_name.is_empty() {
            continue;
        }

        let is_system = apk_path.as_deref().is_some_and(is_system_path);
        let is_enabled = !disabled_packages.contains(&package_name);
        let is_play_store = play_store_packages.contains(&package_name);

        if filter == "playstore" && !is_play_store {
            continue;
        }
        if filter == "sideloaded" && is_play_store {
            continue;
        }

        packages.push(PackageInfo {
            package_name,
            apk_path,
            is_system,
            is_enabled,
            is_play_store,
        });
    }

    packages.sort_by(|a, b| a.package_name.cmp(&b.package_name));
    packages
}

/// Lists packages installed on the watch with advanced metadata and filtering
pub async fn list_packages(serial: &str, filter: &str) -> Result<Vec<PackageInfo>, String> {
    let pm_flags = match filter {
        "user" | "playstore" | "sideloaded" => vec!["pm", "list", "packages", "-3", "-f"],
        "system" => vec!["pm", "list", "packages", "-s", "-f"],
        "uninstalled" | "hidden" => vec!["pm", "list", "packages", "-u", "-f"],
        _ => vec!["pm", "list", "packages", "-f"],
    };

    let (list_res, installer_res, disabled_res) = tokio::join!(
        run_adb_shell_args(serial, &pm_flags),
        run_adb_shell_args(serial, &["pm", "list", "packages", "-i"]),
        run_adb_shell_args(serial, &["pm", "list", "packages", "-d"]),
    );

    let list_output = list_res?;
    let installer_output = installer_res.unwrap_or_default();
    let disabled_output = disabled_res.unwrap_or_default();

    Ok(parse_packages_output(
        &list_output,
        &installer_output,
        &disabled_output,
        filter,
    ))
}

/// Sideloads an APK file to the watch (only auto-grants runtime permissions if requested).
pub async fn install_apk(
    serial: &str,
    apk_path: &str,
    grant_permissions: bool,
) -> Result<String, String> {
    if !Path::new(apk_path).is_file() {
        return Err(format!("APK file does not exist: {}", apk_path));
    }
    let mut args = vec!["install", "-r"];
    if grant_permissions {
        args.push("-g");
    }
    args.push(apk_path);

    let output = run_adb_device_with_timeout(serial, &args, LONG_ADB_TIMEOUT_SECS).await?;
    let lower = output.to_lowercase();
    if lower.contains("success") {
        Ok(output.trim().to_string())
    } else {
        Err(output.trim().to_string())
    }
}

/// Uninstalls an application from the watch
pub async fn uninstall_package(
    serial: &str,
    package: &str,
    keep_data: bool,
) -> Result<String, String> {
    validate_package_name(package)?;
    let output = if keep_data {
        run_adb_shell_args(serial, &["pm", "uninstall", "-k", "--user", "0", package]).await?
    } else {
        run_adb_shell_args(serial, &["pm", "uninstall", "--user", "0", package]).await?
    };

    if output.to_lowercase().contains("failure") {
        Err(output.trim().to_string())
    } else {
        Ok(output.trim().to_string())
    }
}

/// Disables an application on the watch
pub async fn disable_package(serial: &str, package: &str) -> Result<String, String> {
    validate_package_name(package)?;
    run_adb_shell_args(serial, &["pm", "disable-user", "--user", "0", package]).await
}

/// Enables an application on the watch
pub async fn enable_package(serial: &str, package: &str) -> Result<String, String> {
    validate_package_name(package)?;
    let enable_res = run_adb_shell_args(serial, &["pm", "enable", package]).await;
    if enable_res.is_ok() {
        return enable_res;
    }
    // Fallback for packages previously uninstalled for user 0
    let _ = run_adb_shell_args(serial, &["cmd", "package", "install-existing", package]).await?;
    run_adb_shell_args(serial, &["pm", "enable", package]).await
}

/// Clears app data and cache
pub async fn clear_package(serial: &str, package: &str) -> Result<String, String> {
    validate_package_name(package)?;
    run_adb_shell_args(serial, &["pm", "clear", package]).await
}

/// Force stops an application
pub async fn force_stop_package(serial: &str, package: &str) -> Result<String, String> {
    validate_package_name(package)?;
    run_adb_shell_args(serial, &["am", "force-stop", package]).await
}

/// Launches an application on the watch screen
pub async fn launch_package(serial: &str, package: &str) -> Result<String, String> {
    validate_package_name(package)?;
    run_adb_shell_args(
        serial,
        &[
            "monkey",
            "-p",
            package,
            "-c",
            "android.intent.category.LAUNCHER",
            "1",
        ],
    )
    .await
}

/// Discovers companion APKs bundled next to the executable or in `Sideload_apks`.
pub fn list_bundled_apks() -> Vec<BundledApk> {
    let mut apks = Vec::new();
    let mut seen = HashSet::new();
    let mut dirs_to_check: Vec<PathBuf> = Vec::new();

    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(dir) = exe_path.parent() {
            dirs_to_check.push(dir.join("Sideload_apks"));
            dirs_to_check.push(dir.join("resources").join("Sideload_apks"));
        }
    }
    dirs_to_check.push(PathBuf::from("Sideload_apks"));
    dirs_to_check.push(PathBuf::from("."));

    for dir_path in dirs_to_check {
        if let Ok(entries) = std::fs::read_dir(&dir_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                let is_apk = path.is_file()
                    && path
                        .extension()
                        .and_then(|e| e.to_str())
                        .is_some_and(|ext| ext.eq_ignore_ascii_case("apk"));
                if !is_apk {
                    continue;
                }

                let canonical = std::fs::canonicalize(&path).unwrap_or(path.clone());
                if !seen.insert(canonical.clone()) {
                    continue;
                }

                let file_name = path
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string();
                let name = file_name
                    .rsplit_once('.')
                    .map(|(stem, _)| stem)
                    .unwrap_or(&file_name)
                    .replace("_wear", "")
                    .replace('_', " ");
                let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);

                apks.push(BundledApk {
                    name,
                    file_name,
                    path: canonical.to_string_lossy().to_string(),
                    size_bytes,
                });
            }
        }
    }

    apks.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    apks
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_packages_output_playstore_and_system() {
        let list = "\
package:/data/app/~~abc/base.apk=com.example.play
package:/data/app/~~def/base.apk=com.example.sideload
package:/system_ext/priv-app/Foo/Foo.apk=com.android.foo
";
        let installers = "\
package:com.example.play  installer=com.android.vending
package:com.example.sideload  installer=com.google.android.packageinstaller
";
        let disabled = "package:com.android.foo\n";

        let play = parse_packages_output(list, installers, disabled, "playstore");
        assert_eq!(play.len(), 1);
        assert_eq!(play[0].package_name, "com.example.play");

        let sideload = parse_packages_output(list, installers, disabled, "sideloaded");
        assert_eq!(sideload.len(), 2); // packageinstaller is NOT Play Store

        let all = parse_packages_output(list, installers, disabled, "all");
        let sys = all.iter().find(|p| p.package_name == "com.android.foo").unwrap();
        assert!(sys.is_system);
        assert!(!sys.is_enabled);
    }
}
