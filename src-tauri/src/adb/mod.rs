pub mod runner;
pub mod connection;
pub mod device_info;
pub mod packages;
pub mod backup;
pub mod display;
pub mod audio;
pub mod optimizer;
pub mod file_manager;
pub mod remote;

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdbDevice {
    pub serial: String,
    pub state: String,
    pub model: Option<String>,
    pub product: Option<String>,
    pub device: Option<String>,
    pub is_wireless: bool,
    pub ip: Option<String>,
    pub port: Option<u16>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceInfo {
    pub serial: String,
    pub manufacturer: String,
    pub model: String,
    pub android_version: String,
    pub sdk_level: String,
    pub wearos_version: Option<String>,
    pub build_number: String,
    pub resolution: String,
    pub density: String,
    pub battery_level: i32,
    pub battery_status: String,
    pub battery_temperature: f32,
    pub ip_address: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatteryInfo {
    pub level: i32,
    pub status: String,
    pub health: String,
    pub temperature: f32,
    pub is_charging: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackageInfo {
    pub package_name: String,
    pub apk_path: Option<String>,
    pub is_system: bool,
    pub is_enabled: bool,
    pub is_play_store: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupMetadata {
    pub id: String,
    pub timestamp: String,
    pub folder_name: String,
    pub folder_path: String,
    pub device_model: Option<String>,
    pub app_count: usize,
    pub packages: Vec<String>,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub is_symlink: bool,
    pub size_bytes: u64,
    pub permissions: String,
    pub modified: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DisplaySettings {
    pub timeout_seconds: i32,
    pub density_dpi: i32,
    pub default_density_dpi: i32,
    pub font_scale: f32,
    pub aod_enabled: bool,
    pub auto_brightness_enabled: bool,
    pub brightness_level: i32,
    pub theater_mode_enabled: bool,
    pub dev_options_enabled: bool,
    pub location_mode: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioVibrationSettings {
    pub ringtone_vibration: bool,
    pub notification_vibration: bool,
    pub haptic_feedback: bool,
    pub ringtone_uri: Option<String>,
    pub notification_uri: Option<String>,
    pub alarm_uri: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnimationScales {
    pub window_animation_scale: f32,
    pub transition_animation_scale: f32,
    pub animator_duration_scale: f32,
}

/// Locates the adb executable across Windows, macOS, and Linux.
pub fn find_adb_path() -> PathBuf {
    if let Ok(path) = which::which("adb") {
        return path;
    }

    let mut candidates: Vec<PathBuf> = Vec::new();

    #[cfg(windows)]
    {
        candidates.extend([
            PathBuf::from(r"C:\Program Files\platform-tools\adb.exe"),
            PathBuf::from(r"C:\Software\platform-tools\adb.exe"),
            PathBuf::from(r"C:\platform-tools\adb.exe"),
            PathBuf::from(r"C:\adb\adb.exe"),
            PathBuf::from(r"C:\Program Files (x86)\Android\android-sdk\platform-tools\adb.exe"),
        ]);
        if let Some(local) = dirs::data_local_dir() {
            candidates.push(local.join("Android").join("Sdk").join("platform-tools").join("adb.exe"));
        }
    }

    #[cfg(target_os = "macos")]
    {
        if let Some(home) = dirs::home_dir() {
            candidates.push(home.join("Library/Android/sdk/platform-tools/adb"));
        }
        candidates.extend([
            PathBuf::from("/opt/homebrew/bin/adb"),
            PathBuf::from("/usr/local/bin/adb"),
        ]);
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Some(home) = dirs::home_dir() {
            candidates.push(home.join("Android/Sdk/platform-tools/adb"));
        }
        candidates.extend([
            PathBuf::from("/usr/bin/adb"),
            PathBuf::from("/usr/local/bin/adb"),
        ]);
    }

    if let Ok(sdk_root) = std::env::var("ANDROID_HOME").or_else(|_| std::env::var("ANDROID_SDK_ROOT")) {
        let exe = if cfg!(windows) { "adb.exe" } else { "adb" };
        candidates.insert(0, PathBuf::from(sdk_root).join("platform-tools").join(exe));
    }

    for candidate in candidates {
        if candidate.exists() {
            return candidate;
        }
    }

    PathBuf::from("adb")
}

/// Locates the scrcpy executable across Windows, macOS, and Linux.
pub fn find_scrcpy_path() -> Option<PathBuf> {
    if let Ok(path) = which::which("scrcpy") {
        return Some(path);
    }

    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(dir) = exe_path.parent() {
            let bin_name = if cfg!(windows) { "scrcpy.exe" } else { "scrcpy" };
            candidates.push(dir.join(bin_name));
            candidates.push(dir.join("bin").join(bin_name));
        }
    }

    #[cfg(windows)]
    candidates.extend([
        PathBuf::from(r"C:\Program Files\scrcpy\scrcpy.exe"),
        PathBuf::from(r"C:\scrcpy\scrcpy.exe"),
        PathBuf::from("scrcpy.exe"),
    ]);

    #[cfg(target_os = "macos")]
    candidates.extend([
        PathBuf::from("/opt/homebrew/bin/scrcpy"),
        PathBuf::from("/usr/local/bin/scrcpy"),
    ]);

    #[cfg(all(unix, not(target_os = "macos")))]
    candidates.extend([
        PathBuf::from("/usr/bin/scrcpy"),
        PathBuf::from("/usr/local/bin/scrcpy"),
    ]);

    candidates.into_iter().find(|p| p.exists())
}

/// Locates the uad-ng executable (Universal Android Debloater).
pub fn find_uad_path() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    let names: &[&str] = if cfg!(windows) {
        &["uad-ng-windows.exe", "uad-ng.exe"]
    } else {
        &["uad-ng", "uad-ng-linux", "uad-ng-macos"]
    };

    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(dir) = exe_path.parent() {
            for name in names {
                candidates.push(dir.join("bin").join(name));
                candidates.push(dir.join("resources").join("bin").join(name));
                candidates.push(dir.join(name));
            }
        }
    }

    for name in names {
        candidates.push(Path::new("bin").join(name));
        candidates.push(Path::new("resources").join("bin").join(name));
        candidates.push(PathBuf::from(name));
    }

    if let Some(found) = candidates.into_iter().find(|p| p.exists()) {
        return Some(found);
    }

    which::which("uad-ng").ok()
}
