use super::device_info::get_device_info;
use super::packages::list_packages;
use super::runner::{
    run_adb_device_with_timeout, run_adb_shell_args, validate_package_name, LONG_ADB_TIMEOUT_SECS,
};
use super::BackupMetadata;
use chrono::Local;
use std::fs;
use std::path::{Path, PathBuf};

/// Returns the default writable backup directory (app data dir instead of CWD).
pub fn default_backup_dir() -> PathBuf {
    if let Some(data_dir) = dirs::data_local_dir() {
        return data_dir.join("wearos-manager").join("Apps_Backup");
    }
    PathBuf::from("Apps_Backup")
}

/// Creates a full or selective backup of installed user applications (including split APKs).
pub async fn backup_user_apps(
    serial: &str,
    target_packages: Option<Vec<String>>,
    output_base_dir: Option<String>,
) -> Result<BackupMetadata, String> {
    let base_dir = output_base_dir
        .map(PathBuf::from)
        .unwrap_or_else(default_backup_dir);

    let timestamp_str = Local::now().format("%Y-%m-%d_%H-%M-%S").to_string();
    let folder_name = format!("Backup_--{}", timestamp_str);
    let backup_folder = base_dir.join(&folder_name);

    fs::create_dir_all(&backup_folder)
        .map_err(|e| format!("Failed to create backup directory: {}", e))?;

    let device_model = get_device_info(serial).await.ok().map(|i| i.model);

    let packages_to_backup = if let Some(pkgs) = target_packages {
        pkgs
    } else {
        let all_user = list_packages(serial, "user").await?;
        all_user.into_iter().map(|p| p.package_name).collect()
    };

    let mut successful_packages = Vec::new();
    let mut total_bytes: u64 = 0;

    for pkg in &packages_to_backup {
        if validate_package_name(pkg).is_err() {
            continue;
        }

        let Ok(path_out) = run_adb_shell_args(serial, &["pm", "path", pkg]).await else {
            continue;
        };

        // Collect ALL APK paths for this package (handles modern split APKs)
        let remote_apk_paths: Vec<String> = path_out
            .lines()
            .filter_map(|l| l.trim().strip_prefix("package:").map(|p| p.trim().to_string()))
            .filter(|p| !p.is_empty())
            .collect();

        if remote_apk_paths.is_empty() {
            continue;
        }

        let pkg_dir = backup_folder.join(pkg);
        if fs::create_dir_all(&pkg_dir).is_err() {
            continue;
        }

        let mut pkg_bytes: u64 = 0;
        let mut all_ok = true;

        for (idx, remote_path) in remote_apk_paths.iter().enumerate() {
            let file_name = Path::new(remote_path)
                .file_name()
                .and_then(|n| n.to_str())
                .filter(|n| n.to_ascii_lowercase().ends_with(".apk"))
                .map(|n| n.to_string())
                .unwrap_or_else(|| {
                    if idx == 0 {
                        "base.apk".to_string()
                    } else {
                        format!("split_{}.apk", idx)
                    }
                });

            let local_dest = pkg_dir.join(file_name);
            let pull_res = run_adb_device_with_timeout(
                serial,
                &["pull", remote_path, &local_dest.to_string_lossy()],
                LONG_ADB_TIMEOUT_SECS,
            )
            .await;

            if pull_res.is_ok() && local_dest.is_file() {
                if let Ok(meta) = local_dest.metadata() {
                    pkg_bytes += meta.len();
                }
            } else {
                all_ok = false;
                break;
            }
        }

        if all_ok && pkg_bytes > 0 {
            total_bytes += pkg_bytes;
            successful_packages.push(pkg.clone());
        } else {
            let _ = fs::remove_dir_all(&pkg_dir);
        }
    }

    if successful_packages.is_empty() && !packages_to_backup.is_empty() {
        let _ = fs::remove_dir_all(&backup_folder);
        return Err("Failed to back up any selected applications".to_string());
    }

    let id = format!("backup-{}", Local::now().timestamp_millis());
    let metadata = BackupMetadata {
        id,
        timestamp: timestamp_str,
        folder_name,
        folder_path: backup_folder.to_string_lossy().to_string(),
        device_model,
        app_count: successful_packages.len(),
        packages: successful_packages,
        size_bytes: total_bytes,
    };

    let manifest_path = backup_folder.join("backup_manifest.json");
    let json = serde_json::to_string_pretty(&metadata)
        .map_err(|e| format!("Failed to serialize backup manifest: {}", e))?;
    fs::write(manifest_path, json)
        .map_err(|e| format!("Failed to write backup manifest: {}", e))?;

    Ok(metadata)
}

fn dir_apk_size(dir: &Path) -> u64 {
    fs::read_dir(dir)
        .ok()
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            let is_apk = p.is_file()
                && p.extension()
                    .and_then(|ext| ext.to_str())
                    .is_some_and(|ext| ext.eq_ignore_ascii_case("apk"));
            if is_apk {
                e.metadata().ok().map(|m| m.len())
            } else {
                None
            }
        })
        .sum()
}

/// Discovers and lists previous backup snapshots
pub fn list_backups(base_dir: Option<String>) -> Result<Vec<BackupMetadata>, String> {
    let mut backups = Vec::new();
    let search_roots = if let Some(dir) = base_dir {
        vec![PathBuf::from(dir)]
    } else {
        vec![
            default_backup_dir(),
            PathBuf::from("Apps_Backup"),
            PathBuf::from("Apps_Backup_old"),
        ]
    };

    let mut seen_folders = std::collections::HashSet::new();

    for root in search_roots {
        if !root.exists() {
            continue;
        }

        if let Ok(entries) = fs::read_dir(&root) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_dir() {
                    continue;
                }

                let canonical = fs::canonicalize(&path).unwrap_or_else(|_| path.clone());
                if !seen_folders.insert(canonical) {
                    continue;
                }

                let folder_name = path
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string();
                if !folder_name.starts_with("Backup_--") {
                    continue;
                }

                let manifest_path = path.join("backup_manifest.json");
                if manifest_path.exists() {
                    if let Ok(content) = fs::read_to_string(&manifest_path) {
                        if let Ok(mut meta) = serde_json::from_str::<BackupMetadata>(&content) {
                            meta.folder_path = path.to_string_lossy().to_string();
                            backups.push(meta);
                            continue;
                        }
                    }
                }

                let mut pkgs = Vec::new();
                let mut size: u64 = 0;
                if let Ok(sub_entries) = fs::read_dir(&path) {
                    for sub in sub_entries.flatten() {
                        let sub_path = sub.path();
                        if sub_path.is_dir() {
                            pkgs.push(sub.file_name().to_string_lossy().to_string());
                            size += dir_apk_size(&sub_path);
                        }
                    }
                }
                pkgs.sort();

                let raw_time = folder_name.trim_start_matches("Backup_--").to_string();
                backups.push(BackupMetadata {
                    id: format!("inferred-{}", folder_name),
                    timestamp: raw_time,
                    folder_name,
                    folder_path: path.to_string_lossy().to_string(),
                    device_model: None,
                    app_count: pkgs.len(),
                    packages: pkgs,
                    size_bytes: size,
                });
            }
        }
    }

    backups.sort_by(|a, b| compare_backup_timestamps(&b.timestamp, &a.timestamp));
    Ok(backups)
}

/// Compares timestamps supporting both ISO (`YYYY-MM-DD_HH-MM-SS`) and legacy (`DD-MM-YYYY_HH-MM`).
fn normalize_timestamp_key(ts: &str) -> String {
    let parts: Vec<&str> = ts.split('_').collect();
    if let Some(date) = parts.first() {
        let d_parts: Vec<&str> = date.split('-').collect();
        if d_parts.len() == 3 && d_parts[0].len() == 2 && d_parts[2].len() == 4 {
            let time = parts.get(1).copied().unwrap_or("00-00");
            return format!("{}-{}-{}_{}", d_parts[2], d_parts[1], d_parts[0], time);
        }
    }
    ts.to_string()
}

fn compare_backup_timestamps(a: &str, b: &str) -> std::cmp::Ordering {
    normalize_timestamp_key(a).cmp(&normalize_timestamp_key(b))
}

/// Deletes a backup snapshot directory (only if it looks like a valid WearOS Manager backup folder).
pub fn delete_backup(backup_folder: &str) -> Result<(), String> {
    let path = Path::new(backup_folder);
    if !path.is_dir() {
        return Err(format!("Backup folder '{}' does not exist", backup_folder));
    }
    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or_default();
    let has_manifest = path.join("backup_manifest.json").is_file();
    if !name.starts_with("Backup_--") && !has_manifest {
        return Err("Refusing to delete a folder that is not a WearOS Manager backup".to_string());
    }
    fs::remove_dir_all(path).map_err(|e| format!("Failed to delete backup: {}", e))
}

/// Restores applications (including split APKs) from a chosen backup folder to the watch.
pub async fn restore_backup(
    serial: &str,
    backup_folder: &str,
    selected_packages: Option<Vec<String>>,
) -> Result<Vec<String>, String> {
    let folder_path = Path::new(backup_folder);
    if !folder_path.is_dir() {
        return Err(format!("Backup folder '{}' does not exist", backup_folder));
    }

    let mut restored = Vec::new();
    let entries = fs::read_dir(folder_path).map_err(|e| e.to_string())?;

    for entry in entries.flatten() {
        let pkg_path = entry.path();
        if !pkg_path.is_dir() {
            continue;
        }

        let pkg_name = pkg_path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        if let Some(ref filter_list) = selected_packages {
            if !filter_list.contains(&pkg_name) {
                continue;
            }
        }

        let mut apk_paths: Vec<String> = fs::read_dir(&pkg_path)
            .ok()
            .into_iter()
            .flatten()
            .flatten()
            .map(|f| f.path())
            .filter(|p| {
                p.is_file()
                    && p.extension()
                        .and_then(|e| e.to_str())
                        .is_some_and(|e| e.eq_ignore_ascii_case("apk"))
            })
            .map(|p| p.to_string_lossy().to_string())
            .collect();
        apk_paths.sort();

        if apk_paths.is_empty() {
            continue;
        }

        let install_res = if apk_paths.len() == 1 {
            run_adb_device_with_timeout(
                serial,
                &["install", "-r", &apk_paths[0]],
                LONG_ADB_TIMEOUT_SECS,
            )
            .await
        } else {
            let mut args: Vec<&str> = vec!["install-multiple", "-r"];
            for p in &apk_paths {
                args.push(p.as_str());
            }
            run_adb_device_with_timeout(serial, &args, LONG_ADB_TIMEOUT_SECS).await
        };

        if let Ok(out) = install_res {
            if out.to_lowercase().contains("success") {
                restored.push(pkg_name);
            }
        }
    }

    Ok(restored)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_timestamp_key_sorts_legacy_and_iso() {
        assert_eq!(
            normalize_timestamp_key("28-01-2025_14-30"),
            "2025-01-28_14-30"
        );
        assert_eq!(
            normalize_timestamp_key("2026-12-05_09-00-01"),
            "2026-12-05_09-00-01"
        );
        assert_eq!(
            compare_backup_timestamps("2026-12-05_09-00-01", "28-01-2025_14-30"),
            std::cmp::Ordering::Greater
        );
    }
}
