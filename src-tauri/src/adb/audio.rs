use super::runner::{
    run_adb_device, run_adb_shell_args, run_adb_shell_with_timeout, QUICK_ADB_TIMEOUT_SECS,
};
use super::AudioVibrationSettings;
use std::path::Path;

fn encode_uri_component(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for byte in s.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' | b'/' => {
                out.push(byte as char);
            }
            _ => out.push_str(&format!("%{:02X}", byte)),
        }
    }
    out
}

/// Retrieves vibration and audio settings from the watch concurrently.
pub async fn get_audio_vibration_settings(serial: &str) -> Result<AudioVibrationSettings, String> {
    let t = QUICK_ADB_TIMEOUT_SECS;
    let (ring_res, ring_legacy_res, notif_res, haptic_res, ring_uri, notif_uri, alarm_uri) =
        tokio::join!(
            run_adb_shell_with_timeout(serial, "settings get system vibrate_when_ringing", t),
            run_adb_shell_with_timeout(serial, "settings get system viberate_when_ringing", t),
            run_adb_shell_with_timeout(serial, "settings get system notification_vibration", t),
            run_adb_shell_with_timeout(serial, "settings get system haptic_feedback_enabled", t),
            run_adb_shell_with_timeout(serial, "settings get system ringtone", t),
            run_adb_shell_with_timeout(serial, "settings get system notification_sound", t),
            run_adb_shell_with_timeout(serial, "settings get system alarm_alert", t),
        );

    if ring_res.is_err() && notif_res.is_err() && haptic_res.is_err() {
        return Err(ring_res
            .err()
            .or_else(|| notif_res.err())
            .or_else(|| haptic_res.err())
            .unwrap_or_else(|| "Failed to read audio settings".to_string()));
    }

    let ring_primary = ring_res.unwrap_or_default().trim().to_string();
    let ringtone_vibration = if ring_primary == "1" || ring_primary == "0" {
        ring_primary == "1"
    } else {
        ring_legacy_res.unwrap_or_default().trim() == "1"
    };

    let notification_vibration = notif_res.unwrap_or_default().trim() == "1";
    let haptic_feedback = haptic_res.unwrap_or_default().trim() == "1";

    let parse_uri = |res: Result<String, String>| {
        res.ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty() && s != "null")
    };

    Ok(AudioVibrationSettings {
        ringtone_vibration,
        notification_vibration,
        haptic_feedback,
        ringtone_uri: parse_uri(ring_uri),
        notification_uri: parse_uri(notif_uri),
        alarm_uri: parse_uri(alarm_uri),
    })
}

pub async fn set_ringtone_vibration(serial: &str, enabled: bool) -> Result<String, String> {
    let val = if enabled { "1" } else { "0" };
    run_adb_shell_args(
        serial,
        &["settings", "put", "system", "vibrate_when_ringing", val],
    )
    .await
}

pub async fn set_notification_vibration(serial: &str, enabled: bool) -> Result<String, String> {
    let val = if enabled { "1" } else { "0" };
    run_adb_shell_args(
        serial,
        &["settings", "put", "system", "notification_vibration", val],
    )
    .await
}

pub async fn set_haptic_feedback(serial: &str, enabled: bool) -> Result<String, String> {
    let val = if enabled { "1" } else { "0" };
    run_adb_shell_args(
        serial,
        &["settings", "put", "system", "haptic_feedback_enabled", val],
    )
    .await
}

/// Uploads an audio file (MP3/OGG/WAV/M4A) to the watch and triggers media store indexing.
pub async fn upload_audio_file(
    serial: &str,
    local_file_path: &str,
    category: &str,
) -> Result<String, String> {
    let path = Path::new(local_file_path);
    if !path.is_file() {
        return Err(format!("File does not exist: {}", local_file_path));
    }

    let remote_dir = match category {
        "ringtone" => "/sdcard/Ringtones",
        "notification" => "/sdcard/Notifications",
        "alarm" => "/sdcard/Alarms",
        other => return Err(format!("Invalid audio category: '{}'", other)),
    };

    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid audio filename".to_string())?;

    run_adb_shell_args(serial, &["mkdir", "-p", "--", remote_dir]).await?;

    let remote_path = format!("{}/{}", remote_dir, file_name);
    run_adb_device(serial, &["push", local_file_path, &remote_path]).await?;

    let file_uri = format!("file://{}", encode_uri_component(&remote_path));
    let _ = run_adb_shell_args(
        serial,
        &[
            "am",
            "broadcast",
            "-a",
            "android.intent.action.MEDIA_SCANNER_SCAN_FILE",
            "-d",
            &file_uri,
        ],
    )
    .await;

    Ok(format!(
        "Uploaded '{}' to {}. Select it in your watch sound settings.",
        file_name, remote_dir
    ))
}
