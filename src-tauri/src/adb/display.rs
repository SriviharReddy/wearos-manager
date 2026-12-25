use super::runner::{run_adb_device, run_adb_shell_args, run_adb_shell_with_timeout, QUICK_ADB_TIMEOUT_SECS};
use super::DisplaySettings;

/// Retrieves current watch display and system customization settings concurrently.
pub async fn get_display_settings(serial: &str) -> Result<DisplaySettings, String> {
    let t = QUICK_ADB_TIMEOUT_SECS;
    let (
        timeout_res,
        density_res,
        font_res,
        ambient_res,
        doze_res,
        auto_bright_res,
        bright_res,
        theater_res,
        dev_res,
        loc_res,
    ) = tokio::join!(
        run_adb_shell_with_timeout(serial, "settings get system screen_off_timeout", t),
        run_adb_shell_with_timeout(serial, "wm density", t),
        run_adb_shell_with_timeout(serial, "settings get system font_scale", t),
        run_adb_shell_with_timeout(serial, "settings get global ambient_enabled", t),
        run_adb_shell_with_timeout(serial, "settings get secure doze_enabled", t),
        run_adb_shell_with_timeout(serial, "settings get system screen_brightness_mode", t),
        run_adb_shell_with_timeout(serial, "settings get system screen_brightness", t),
        run_adb_shell_with_timeout(serial, "settings get global theater_mode_on", t),
        run_adb_shell_with_timeout(serial, "settings get global development_settings_enabled", t),
        run_adb_shell_with_timeout(serial, "settings get secure location_mode", t),
    );

    if timeout_res.is_err() && density_res.is_err() && font_res.is_err() {
        return Err(timeout_res
            .err()
            .or_else(|| density_res.err())
            .or_else(|| font_res.err())
            .unwrap_or_else(|| "Failed to read display settings".to_string()));
    }

    let timeout_ms = timeout_res
        .unwrap_or_default()
        .trim()
        .parse::<i64>()
        .unwrap_or(15000);
    let timeout_seconds = (timeout_ms / 1000).clamp(1, 86400) as i32;

    let density_raw = density_res.unwrap_or_default();
    let mut density_dpi = 320;
    let mut default_density_dpi = 320;
    for line in density_raw.lines() {
        if let Some(rest) = line.trim().strip_prefix("Physical density:") {
            default_density_dpi = rest.trim().parse::<i32>().unwrap_or(320);
            density_dpi = default_density_dpi;
        } else if let Some(rest) = line.trim().strip_prefix("Override density:") {
            density_dpi = rest.trim().parse::<i32>().unwrap_or(default_density_dpi);
        }
    }

    let font_scale = font_res
        .unwrap_or_default()
        .trim()
        .parse::<f32>()
        .ok()
        .filter(|v| v.is_finite() && *v > 0.0)
        .unwrap_or(1.0);

    // Wear OS uses `global ambient_enabled` for Always-On Display; fallback to `secure doze_enabled`.
    let ambient_val = ambient_res.unwrap_or_default().trim().to_string();
    let aod_enabled = if ambient_val == "1" || ambient_val == "0" {
        ambient_val == "1"
    } else {
        doze_res.unwrap_or_default().trim() == "1"
    };

    let auto_brightness_enabled = auto_bright_res.unwrap_or_default().trim() == "1";
    let brightness_level = bright_res
        .unwrap_or_default()
        .trim()
        .parse::<i32>()
        .unwrap_or(128)
        .clamp(0, 255);
    let theater_mode_enabled = theater_res.unwrap_or_default().trim() == "1";
    let dev_options_enabled = dev_res.unwrap_or_default().trim() == "1";
    let location_mode = loc_res
        .unwrap_or_default()
        .trim()
        .parse::<i32>()
        .unwrap_or(3)
        .clamp(0, 3);

    Ok(DisplaySettings {
        timeout_seconds,
        density_dpi,
        default_density_dpi,
        font_scale,
        aod_enabled,
        auto_brightness_enabled,
        brightness_level,
        theater_mode_enabled,
        dev_options_enabled,
        location_mode,
    })
}

pub async fn set_screen_timeout(serial: &str, seconds: i32) -> Result<String, String> {
    if !(1..=86400).contains(&seconds) {
        return Err("Screen timeout must be between 1 and 86400 seconds".to_string());
    }
    let ms = (seconds as i64 * 1000).to_string();
    run_adb_shell_args(serial, &["settings", "put", "system", "screen_off_timeout", &ms]).await
}

pub async fn set_density(serial: &str, dpi: i32) -> Result<String, String> {
    if !(120..=960).contains(&dpi) {
        return Err("Display density (DPI) must be between 120 and 960".to_string());
    }
    let dpi_str = dpi.to_string();
    run_adb_shell_args(serial, &["wm", "density", &dpi_str]).await
}

pub async fn reset_density(serial: &str) -> Result<String, String> {
    run_adb_shell_args(serial, &["wm", "density", "reset"]).await
}

pub async fn set_font_scale(serial: &str, scale: f32) -> Result<String, String> {
    if !scale.is_finite() || !(0.5..=2.5).contains(&scale) {
        return Err("Font scale must be between 0.5 and 2.5".to_string());
    }
    let scale_str = format!("{:.2}", scale);
    run_adb_shell_args(serial, &["settings", "put", "system", "font_scale", &scale_str]).await
}

pub async fn set_aod(serial: &str, enabled: bool) -> Result<String, String> {
    let val = if enabled { "1" } else { "0" };
    // Update both Wear OS `ambient_enabled` and legacy `doze_enabled`
    let _ = run_adb_shell_args(serial, &["settings", "put", "secure", "doze_enabled", val]).await;
    run_adb_shell_args(serial, &["settings", "put", "global", "ambient_enabled", val]).await
}

pub async fn set_auto_brightness(serial: &str, enabled: bool) -> Result<String, String> {
    let val = if enabled { "1" } else { "0" };
    run_adb_shell_args(
        serial,
        &["settings", "put", "system", "screen_brightness_mode", val],
    )
    .await
}

pub async fn set_brightness(serial: &str, level: i32) -> Result<String, String> {
    let clamped = level.clamp(0, 255).to_string();
    run_adb_shell_args(
        serial,
        &["settings", "put", "system", "screen_brightness", &clamped],
    )
    .await
}

pub async fn set_theater_mode(serial: &str, enabled: bool) -> Result<String, String> {
    let val = if enabled { "1" } else { "0" };
    run_adb_shell_args(serial, &["settings", "put", "global", "theater_mode_on", val]).await
}

pub async fn set_dev_options(serial: &str, enabled: bool) -> Result<String, String> {
    let val = if enabled { "1" } else { "0" };
    run_adb_shell_args(
        serial,
        &["settings", "put", "global", "development_settings_enabled", val],
    )
    .await
}

pub async fn set_location_mode(serial: &str, mode: i32) -> Result<String, String> {
    if !(0..=3).contains(&mode) {
        return Err("Location mode must be between 0 and 3".to_string());
    }
    let mode_str = mode.to_string();
    run_adb_shell_args(serial, &["settings", "put", "secure", "location_mode", &mode_str]).await
}

pub async fn reboot_device(serial: &str, mode: &str) -> Result<String, String> {
    match mode {
        "recovery" => run_adb_device(serial, &["reboot", "recovery"]).await,
        "bootloader" => run_adb_device(serial, &["reboot", "bootloader"]).await,
        _ => run_adb_device(serial, &["reboot"]).await,
    }
}
