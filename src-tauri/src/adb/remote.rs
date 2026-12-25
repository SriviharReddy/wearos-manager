use super::find_scrcpy_path;
use super::runner::{run_adb_device, run_adb_raw, run_adb_shell_args};
use base64::Engine;
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};

const PNG_MAGIC: &[u8; 8] = b"\x89PNG\r\n\x1a\n";

/// Emits an Android hardware / DPAD key event
pub async fn send_keyevent(serial: &str, keycode: i32) -> Result<String, String> {
    if !(0..=1000).contains(&keycode) {
        return Err(format!("Invalid keycode: {}", keycode));
    }
    let code_str = keycode.to_string();
    run_adb_shell_args(serial, &["input", "keyevent", &code_str]).await
}

/// Injects text into the focused watch input field (e.g. keyboard typing)
pub async fn send_text(serial: &str, text: &str) -> Result<String, String> {
    if text.chars().any(|c| c == '\0' || c == '\n' || c == '\r') {
        return Err("Text cannot contain newline or NUL characters".to_string());
    }
    // Android `input text` interprets `%s` as a space; POSIX single-quoting prevents shell injection.
    let encoded = text.replace(' ', "%s");
    run_adb_shell_args(serial, &["input", "text", &encoded]).await
}

fn is_valid_png(bytes: &[u8]) -> bool {
    bytes.len() >= PNG_MAGIC.len() && &bytes[..PNG_MAGIC.len()] == PNG_MAGIC
}

/// Takes a screenshot from the watch and returns it as a Base64 data URL
pub async fn take_screenshot(serial: &str) -> Result<String, String> {
    let png_bytes = match run_adb_raw(serial, &["exec-out", "screencap", "-p"]).await {
        Ok(bytes) if is_valid_png(&bytes) => bytes,
        _ => {
            // Fallback: screencap to unique temp file on watch and pull
            let nonce = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let remote_tmp = format!("/sdcard/.wearos_shot_{}.png", nonce);
            let local_tmp = std::env::temp_dir().join(format!(
                "wearos_screenshot_{}_{}.png",
                std::process::id(),
                nonce
            ));

            run_adb_shell_args(serial, &["screencap", "-p", &remote_tmp]).await?;
            let pull_res =
                run_adb_device(serial, &["pull", &remote_tmp, &local_tmp.to_string_lossy()]).await;
            let _ = run_adb_shell_args(serial, &["rm", "-f", "--", &remote_tmp]).await;
            pull_res?;

            let read_res = std::fs::read(&local_tmp)
                .map_err(|e| format!("Failed to read pulled screenshot: {}", e));
            let _ = std::fs::remove_file(&local_tmp);
            let bytes = read_res?;
            if !is_valid_png(&bytes) {
                return Err("Captured screenshot is not a valid PNG image".to_string());
            }
            bytes
        }
    };

    let b64 = base64::engine::general_purpose::STANDARD.encode(&png_bytes);
    Ok(format!("data:image/png;base64,{}", b64))
}

/// Saves a base64 PNG data URL to the specified path chosen by the user via native Save dialog.
pub fn save_screenshot_to_path(file_path: &str, base64_data: &str) -> Result<(), String> {
    let raw_b64 = base64_data
        .strip_prefix("data:image/png;base64,")
        .unwrap_or(base64_data);
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(raw_b64)
        .map_err(|e| format!("Invalid screenshot data: {}", e))?;
    if !is_valid_png(&bytes) {
        return Err("Refusing to save invalid PNG data".to_string());
    }
    std::fs::write(file_path, bytes).map_err(|e| format!("Failed to save screenshot: {}", e))
}

/// Launches scrcpy in a standalone window for low-latency live screen mirroring and control
pub fn launch_scrcpy(serial: &str) -> Result<String, String> {
    let scrcpy_bin = find_scrcpy_path().ok_or_else(|| {
        "scrcpy was not found on your system. Please install scrcpy or place it in the application directory."
            .to_string()
    })?;

    let mut cmd = Command::new(scrcpy_bin);
    cmd.arg("-s")
        .arg(serial)
        .arg("--window-title")
        .arg("WearOS Manager - Watch Mirror")
        .arg("--max-size")
        .arg("800")
        .arg("--stay-awake")
        .arg("--always-on-top")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        const DETACHED_PROCESS: u32 = 0x00000008;
        cmd.creation_flags(CREATE_NO_WINDOW | DETACHED_PROCESS);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start scrcpy: {}", e))?;

    // Briefly check for immediate crash (e.g. missing DLL or bad CLI flag)
    std::thread::sleep(std::time::Duration::from_millis(250));
    if let Ok(Some(status)) = child.try_wait() {
        if !status.success() {
            return Err(format!("scrcpy exited immediately with status: {}", status));
        }
    }

    Ok("scrcpy screen mirror launched successfully".to_string())
}
