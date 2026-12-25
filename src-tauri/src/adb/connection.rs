use super::runner::{run_adb, run_adb_with_timeout, QUICK_ADB_TIMEOUT_SECS};
use super::AdbDevice;
use regex::Regex;
use std::sync::OnceLock;

fn ipv4_port_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^(\d{1,3}(?:\.\d{1,3}){3}):(\d+)$").unwrap())
}

fn ipv6_port_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^\[([0-9a-fA-F:]+)\]:(\d+)$").unwrap())
}

fn prop_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"(\w+):(\S+)").unwrap())
}

fn validate_host(ip: &str) -> Result<String, String> {
    let trimmed = ip.trim();
    if trimmed.is_empty() {
        return Err("Host / IP address cannot be empty".to_string());
    }
    if trimmed.starts_with('-') || trimmed.chars().any(|c| c.is_whitespace() || c == '\0') {
        return Err(format!("Invalid host / IP address: '{}'", trimmed));
    }
    Ok(trimmed.to_string())
}

fn format_target(host: &str, port: u16) -> String {
    if host.contains(':') && !host.starts_with('[') {
        format!("[{}]:{}", host, port)
    } else {
        format!("{}:{}", host, port)
    }
}

/// Parses `adb devices -l` output into structured `AdbDevice` records.
pub fn parse_devices_output(output: &str) -> Vec<AdbDevice> {
    let mut devices = Vec::new();

    for line in output.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with("* daemon") || line.starts_with("List of devices") {
            continue;
        }

        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.is_empty() {
            continue;
        }

        let serial = parts[0].to_string();
        let state = if parts.len() > 1 {
            parts[1].to_string()
        } else {
            "unknown".to_string()
        };

        let mut model = None;
        let mut product = None;
        let mut device_name = None;

        for cap in prop_re().captures_iter(line) {
            let key = &cap[1];
            let val = &cap[2];
            match key {
                "model" => model = Some(val.replace('_', " ")),
                "product" => product = Some(val.to_string()),
                "device" => device_name = Some(val.to_string()),
                _ => {}
            }
        }

        let (is_wireless, ip, port) = if let Some(caps) = ipv4_port_re().captures(&serial) {
            (true, Some(caps[1].to_string()), caps[2].parse::<u16>().ok())
        } else if let Some(caps) = ipv6_port_re().captures(&serial) {
            (true, Some(caps[1].to_string()), caps[2].parse::<u16>().ok())
        } else if serial.contains("._adb-tls-connect._tcp") || serial.contains("._adb_connect._tcp") {
            (true, None, None)
        } else {
            (false, None, None)
        };

        devices.push(AdbDevice {
            serial,
            state,
            model,
            product,
            device: device_name,
            is_wireless,
            ip,
            port,
        });
    }

    devices
}

/// Lists all connected ADB devices and parses their attributes
pub async fn list_devices() -> Result<Vec<AdbDevice>, String> {
    let output = run_adb_with_timeout(&["devices", "-l"], QUICK_ADB_TIMEOUT_SECS).await?;
    Ok(parse_devices_output(&output))
}

/// Connects to a device via IP/hostname and Port (e.g. 192.168.1.37:5555 or dynamic port)
pub async fn connect_device(ip: &str, port: u16) -> Result<String, String> {
    let host = validate_host(ip)?;
    if port == 0 {
        return Err("Port must be between 1 and 65535".to_string());
    }
    let target = format_target(&host, port);
    let output = run_adb_with_timeout(&["connect", &target], QUICK_ADB_TIMEOUT_SECS).await?;
    let lower = output.to_lowercase();
    if lower.contains("connected to") || lower.contains("already connected") {
        Ok(output.trim().to_string())
    } else {
        Err(output.trim().to_string())
    }
}

/// Disconnects a specific wireless device, or disconnects all wireless devices if `ip` is empty.
pub async fn disconnect_device(ip: &str, port: Option<u16>) -> Result<String, String> {
    let trimmed = ip.trim();
    if trimmed.is_empty() {
        return run_adb_with_timeout(&["disconnect"], QUICK_ADB_TIMEOUT_SECS).await;
    }
    let host = validate_host(trimmed)?;
    let target = if let Some(p) = port {
        format_target(&host, p)
    } else {
        host
    };
    run_adb_with_timeout(&["disconnect", &target], QUICK_ADB_TIMEOUT_SECS).await
}

/// Pairs a device (Wear OS 3 / 4 / 5 wireless debugging) using pair port and 6-digit code.
pub async fn pair_device(ip: &str, port: u16, code: &str) -> Result<String, String> {
    let host = validate_host(ip)?;
    if port == 0 {
        return Err("Pairing port must be between 1 and 65535".to_string());
    }
    let clean_code: String = code.chars().filter(|c| !c.is_whitespace()).collect();
    if clean_code.len() != 6 || !clean_code.chars().all(|c| c.is_ascii_digit()) {
        return Err("Pairing code must be a 6-digit number".to_string());
    }
    let target = format_target(&host, port);
    let output =
        run_adb_with_timeout(&["pair", &target, &clean_code], QUICK_ADB_TIMEOUT_SECS).await?;
    let lower = output.to_lowercase();
    if lower.contains("successfully paired") {
        Ok(output.trim().to_string())
    } else {
        Err(output.trim().to_string())
    }
}

/// Restarts the ADB server
pub async fn restart_server() -> Result<String, String> {
    let _ = run_adb_with_timeout(&["kill-server"], QUICK_ADB_TIMEOUT_SECS).await;
    run_adb(&["start-server"]).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_devices_output() {
        let sample = "\
* daemon not running; starting now at tcp:5037
* daemon started successfully
List of devices attached
192.168.1.37:41234     device product:wisebl model:SM_R870 device:wisebl transport_id:1
adb-R3AX123456-abc123._adb-tls-connect._tcp device product:aurora model:Pixel_Watch_2 transport_id:2
[fe80::1]:5555         unauthorized transport_id:3
R3AX999999             offline product:heart model:SM_R860 transport_id:4
";
        let devices = parse_devices_output(sample);
        assert_eq!(devices.len(), 4);

        assert!(devices[0].is_wireless);
        assert_eq!(devices[0].ip.as_deref(), Some("192.168.1.37"));
        assert_eq!(devices[0].port, Some(41234));
        assert_eq!(devices[0].model.as_deref(), Some("SM R870"));

        assert!(devices[1].is_wireless);
        assert_eq!(devices[1].ip, None);
        assert_eq!(devices[1].model.as_deref(), Some("Pixel Watch 2"));

        assert!(devices[2].is_wireless);
        assert_eq!(devices[2].ip.as_deref(), Some("fe80::1"));
        assert_eq!(devices[2].port, Some(5555));
        assert_eq!(devices[2].state, "unauthorized");

        assert!(!devices[3].is_wireless);
        assert_eq!(devices[3].state, "offline");
    }

    #[test]
    fn test_validate_host() {
        assert!(validate_host("192.168.1.10").is_ok());
        assert!(validate_host("-e").is_err());
        assert!(validate_host("192.168.1.10 foo").is_err());
        assert!(validate_host("").is_err());
    }
}
