use super::runner::{run_adb_shell_with_timeout, QUICK_ADB_TIMEOUT_SECS};
use super::{BatteryInfo, DeviceInfo};

/// Extracts the active value from `wm size` or `wm density`, preferring `Override` over `Physical`.
pub fn parse_wm_value(output: &str, kind: &str) -> Option<String> {
    let override_prefix = format!("Override {}:", kind);
    let physical_prefix = format!("Physical {}:", kind);

    let mut override_val = None;
    let mut physical_val = None;

    for line in output.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix(&override_prefix) {
            let v = rest.trim();
            if !v.is_empty() {
                override_val = Some(v.to_string());
            }
        } else if let Some(rest) = trimmed.strip_prefix(&physical_prefix) {
            let v = rest.trim();
            if !v.is_empty() {
                physical_val = Some(v.to_string());
            }
        }
    }

    override_val.or(physical_val)
}

/// Extracts the source IPv4/IPv6 address immediately following `src` in `ip route` output.
pub fn parse_ip_route(output: &str) -> Option<String> {
    for line in output.lines() {
        let mut iter = line.split_whitespace();
        while let Some(token) = iter.next() {
            if token == "src" {
                if let Some(ip) = iter.next() {
                    if !ip.is_empty() {
                        return Some(ip.to_string());
                    }
                }
            }
        }
    }
    None
}

fn map_wearos_version(sdk_level: &str, prop_value: Option<String>) -> Option<String> {
    if let Some(ver) = prop_value.filter(|s| !s.is_empty() && s != "null") {
        if ver.to_lowercase().starts_with("wear os") {
            return Some(ver);
        }
        return Some(format!("Wear OS {}", ver));
    }

    let sdk_num = sdk_level.parse::<i32>().ok()?;
    let mapped = match sdk_num {
        s if s >= 35 => "Wear OS 5.1 / 6.0",
        34 => "Wear OS 5.0",
        33 => "Wear OS 4.0",
        31 | 32 => "Wear OS 3.5+",
        30 => "Wear OS 3.x",
        28 => "Wear OS 2.x",
        s if s <= 27 => "Wear OS 1.x / 2.0",
        _ => "Wear OS",
    };
    Some(mapped.to_string())
}

/// Retrieves comprehensive device and hardware information concurrently.
pub async fn get_device_info(serial: &str) -> Result<DeviceInfo, String> {
    let t = QUICK_ADB_TIMEOUT_SECS;
    let (
        manufacturer_res,
        model_res,
        android_res,
        sdk_res,
        build_res,
        wear_res,
        res_raw,
        den_raw,
        bat_res,
        ip_res,
    ) = tokio::join!(
        run_adb_shell_with_timeout(serial, "getprop ro.product.manufacturer", t),
        run_adb_shell_with_timeout(serial, "getprop ro.product.model", t),
        run_adb_shell_with_timeout(serial, "getprop ro.build.version.release", t),
        run_adb_shell_with_timeout(serial, "getprop ro.build.version.sdk", t),
        run_adb_shell_with_timeout(serial, "getprop ro.build.display.id", t),
        run_adb_shell_with_timeout(serial, "getprop ro.wear.version", t),
        run_adb_shell_with_timeout(serial, "wm size", t),
        run_adb_shell_with_timeout(serial, "wm density", t),
        get_battery_info(serial),
        run_adb_shell_with_timeout(serial, "ip route", t),
    );

    // If core identity queries failed, surface the error rather than fabricating fake device info.
    if manufacturer_res.is_err() && model_res.is_err() && android_res.is_err() {
        return Err(model_res
            .err()
            .or_else(|| manufacturer_res.err())
            .or_else(|| android_res.err())
            .unwrap_or_else(|| "Failed to query device information".to_string()));
    }

    let manufacturer = manufacturer_res
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Unknown".to_string());

    let model = model_res
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "WearOS Device".to_string());

    let android_version = android_res
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Unknown".to_string());

    let sdk_level = sdk_res
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Unknown".to_string());

    let build_number = build_res
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Unknown".to_string());

    let wearos_version = map_wearos_version(
        &sdk_level,
        wear_res.ok().map(|s| s.trim().to_string()),
    );

    let resolution = res_raw
        .ok()
        .and_then(|s| parse_wm_value(&s, "size"))
        .unwrap_or_else(|| "Unknown".to_string());

    let density = den_raw
        .ok()
        .and_then(|s| parse_wm_value(&s, "density"))
        .unwrap_or_else(|| "Unknown".to_string());

    let battery = bat_res.unwrap_or(BatteryInfo {
        level: 0,
        status: "Unknown".to_string(),
        health: "Unknown".to_string(),
        temperature: 0.0,
        is_charging: false,
    });

    let ip_address = ip_res.ok().and_then(|s| parse_ip_route(&s));

    Ok(DeviceInfo {
        serial: serial.to_string(),
        manufacturer,
        model,
        android_version,
        sdk_level,
        wearos_version,
        build_number,
        resolution,
        density,
        battery_level: battery.level,
        battery_status: battery.status,
        battery_temperature: battery.temperature,
        ip_address,
    })
}

/// Parses `dumpsys battery` output for battery percentage, status, and temperature
pub async fn get_battery_info(serial: &str) -> Result<BatteryInfo, String> {
    let output = run_adb_shell_with_timeout(serial, "dumpsys battery", QUICK_ADB_TIMEOUT_SECS).await?;
    Ok(parse_battery_output(&output))
}

pub fn parse_battery_output(output: &str) -> BatteryInfo {
    let mut level = 0;
    let mut status_code = 1;
    let mut health_code = 1;
    let mut temp_raw = 0;

    for line in output.lines() {
        let line = line.trim();
        if let Some(val) = line.strip_prefix("level:") {
            level = val.trim().parse::<i32>().unwrap_or(0);
        } else if let Some(val) = line.strip_prefix("status:") {
            status_code = val.trim().parse::<i32>().unwrap_or(1);
        } else if let Some(val) = line.strip_prefix("health:") {
            health_code = val.trim().parse::<i32>().unwrap_or(1);
        } else if let Some(val) = line.strip_prefix("temperature:") {
            temp_raw = val.trim().parse::<i32>().unwrap_or(0);
        }
    }

    let status = match status_code {
        2 => "Charging",
        3 => "Discharging",
        4 => "Not Charging",
        5 => "Full",
        _ => "Unknown",
    }
    .to_string();

    let health = match health_code {
        2 => "Good",
        3 => "Overheat",
        4 => "Dead",
        5 => "Over Voltage",
        _ => "Unknown",
    }
    .to_string();

    let temperature = temp_raw as f32 / 10.0;
    let is_charging = status_code == 2 || status_code == 5;

    BatteryInfo {
        level,
        status,
        health,
        temperature,
        is_charging,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_battery_output() {
        let sample = "Current Battery Service state:\n  AC powered: false\n  USB powered: true\n  status: 2\n  health: 2\n  present: true\n  level: 84\n  scale: 100\n  voltage: 4120\n  temperature: 285\n  technology: Li-ion";
        let info = parse_battery_output(sample);
        assert_eq!(info.level, 84);
        assert_eq!(info.status, "Charging");
        assert_eq!(info.health, "Good");
        assert_eq!(info.temperature, 28.5);
        assert!(info.is_charging);
    }

    #[test]
    fn test_parse_wm_value_prefers_override() {
        let density = "Physical density: 320\nOverride density: 280\n";
        assert_eq!(parse_wm_value(density, "density").as_deref(), Some("280"));

        let physical_only = "Physical size: 454x454\n";
        assert_eq!(parse_wm_value(physical_only, "size").as_deref(), Some("454x454"));
    }

    #[test]
    fn test_parse_ip_route_extracts_src_ip() {
        let route = "192.168.1.0/24 dev wlan0 proto kernel scope link src 192.168.1.42 metric 600\n";
        assert_eq!(parse_ip_route(route).as_deref(), Some("192.168.1.42"));
        assert_eq!(parse_ip_route("default via 192.168.1.1 dev wlan0"), None);
    }
}
