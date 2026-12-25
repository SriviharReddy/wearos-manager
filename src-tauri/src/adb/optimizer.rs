use super::runner::{
    run_adb_shell_args, run_adb_shell_args_with_timeout, run_adb_shell_with_timeout,
    validate_package_name, LONG_ADB_TIMEOUT_SECS, QUICK_ADB_TIMEOUT_SECS,
};
use super::AnimationScales;

/// Retrieves current window and transition animation scales concurrently.
pub async fn get_animation_scales(serial: &str) -> Result<AnimationScales, String> {
    let t = QUICK_ADB_TIMEOUT_SECS;
    let (win_res, trans_res, anim_res) = tokio::join!(
        run_adb_shell_with_timeout(serial, "settings get global window_animation_scale", t),
        run_adb_shell_with_timeout(serial, "settings get global transition_animation_scale", t),
        run_adb_shell_with_timeout(serial, "settings get global animator_duration_scale", t),
    );

    if win_res.is_err() && trans_res.is_err() && anim_res.is_err() {
        return Err(win_res
            .err()
            .or_else(|| trans_res.err())
            .or_else(|| anim_res.err())
            .unwrap_or_else(|| "Failed to read animation scales".to_string()));
    }

    let parse_scale = |res: Result<String, String>| {
        res.unwrap_or_default()
            .trim()
            .parse::<f32>()
            .ok()
            .filter(|v| v.is_finite() && *v >= 0.0)
            .unwrap_or(1.0)
    };

    Ok(AnimationScales {
        window_animation_scale: parse_scale(win_res),
        transition_animation_scale: parse_scale(trans_res),
        animator_duration_scale: parse_scale(anim_res),
    })
}

/// Sets animation scale (e.g. 0.5 for 2x faster, 0.0 for instant, 1.0 for default)
pub async fn set_animation_scales(serial: &str, scale: f32) -> Result<String, String> {
    if !scale.is_finite() || !(0.0..=10.0).contains(&scale) {
        return Err("Animation scale must be between 0.0 and 10.0".to_string());
    }
    let scale_str = format!("{:.2}", scale);
    run_adb_shell_args(
        serial,
        &["settings", "put", "global", "window_animation_scale", &scale_str],
    )
    .await?;
    run_adb_shell_args(
        serial,
        &["settings", "put", "global", "transition_animation_scale", &scale_str],
    )
    .await?;
    run_adb_shell_args(
        serial,
        &["settings", "put", "global", "animator_duration_scale", &scale_str],
    )
    .await?;

    Ok(format!("Animation scales updated to {}x", scale_str))
}

/// Executes ART dexopt compilation to optimize CPU and battery performance (uses extended timeout).
pub async fn run_dexopt(
    serial: &str,
    mode: &str, // "speed-profile" or "everything"
    package: Option<String>,
) -> Result<String, String> {
    let compile_mode = match mode {
        "everything" => "everything",
        "speed-profile" => "speed-profile",
        other => return Err(format!("Unsupported dexopt mode: '{}'", other)),
    };

    if let Some(ref pkg) = package {
        validate_package_name(pkg)?;
        run_adb_shell_args_with_timeout(
            serial,
            &["cmd", "package", "compile", "-m", compile_mode, "-f", pkg],
            LONG_ADB_TIMEOUT_SECS,
        )
        .await
    } else {
        run_adb_shell_args_with_timeout(
            serial,
            &["cmd", "package", "compile", "-m", compile_mode, "-a"],
            LONG_ADB_TIMEOUT_SECS,
        )
        .await
    }
}

/// Trims system/app caches using Android's `pm trim-caches` command.
pub async fn clear_all_caches(serial: &str) -> Result<String, String> {
    // Valid Android syntax: `pm trim-caches <DESIRED_FREE_SPACE>` (not per-package).
    let out = run_adb_shell_args(serial, &["pm", "trim-caches", "999999999999"]).await?;
    if out.trim().is_empty() {
        Ok("System and app caches trimmed successfully.".to_string())
    } else {
        Ok(out.trim().to_string())
    }
}

/// Toggles Android adaptive battery optimization
pub async fn set_adaptive_battery(serial: &str, enabled: bool) -> Result<String, String> {
    let val = if enabled { "1" } else { "0" };
    run_adb_shell_args(
        serial,
        &[
            "settings",
            "put",
            "global",
            "adaptive_battery_management_enabled",
            val,
        ],
    )
    .await
}

/// Applies common Galaxy Watch & Wear OS debloat tweaks
pub async fn apply_watch_optimizations(serial: &str) -> Result<Vec<String>, String> {
    let bloat_candidates = [
        "com.samsung.android.bixby.agent",
        "com.samsung.android.bixby.wakeup",
        "com.samsung.android.easysetup",
        "com.google.android.apps.wearable.retailattractloop",
    ];

    let mut disabled = Vec::new();
    for pkg in &bloat_candidates {
        if let Ok(out) = run_adb_shell_args(serial, &["pm", "disable-user", "--user", "0", pkg]).await
        {
            let lower = out.to_lowercase();
            if lower.contains("disabled") || lower.contains("new state") {
                disabled.push((*pkg).to_string());
            }
        }
    }

    Ok(disabled)
}
