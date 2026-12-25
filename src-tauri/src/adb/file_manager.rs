use super::runner::{
    is_protected_remote_path, run_adb_device, run_adb_shell_args, validate_remote_path,
};
use super::FileEntry;
use regex::Regex;
use std::path::Path;
use std::sync::OnceLock;

fn iso_ls_re() -> &'static Regex {
    // Matches toybox/Android `ls -la` lines like:
    // drwxrwx--x 4 root sdcard_rw 4096 2025-03-12 10:22 Download
    // -rw-rw---- 1 u0_a123 media_rw 123456 2025-03-12 10:22:05 My File Name.jpg
    // crw-rw---- 1 root system 10, 52 2025-03-12 10:22 alarm
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(
            r"^([\-dlcbps][rwxstST\-]{9}[+@.]?)\s+(?:\d+\s+)?\S+\s+\S+\s+(?:(\d+)(?:,\s*\d+)?)\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?)\s+(.+)$",
        )
        .unwrap()
    })
}

fn posix_ls_re() -> &'static Regex {
    // Matches BSD/GNU-style `ls -la` lines like:
    // -rw-r--r-- 1 user group 4096 Mar 12 10:22 My File.txt
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(
            r"^([\-dlcbps][rwxstST\-]{9}[+@.]?)\s+(?:\d+\s+)?\S+\s+\S+\s+(\d+)\s+([A-Z][a-z]{2}\s+\d{1,2}\s+(?:\d{2}:\d{2}|\d{4}))\s+(.+)$",
        )
        .unwrap()
    })
}

fn join_remote_path(base: &str, name: &str) -> String {
    if base.ends_with('/') {
        format!("{}{}", base, name)
    } else {
        format!("{}/{}", base, name)
    }
}

/// Parses `ls -la` output into sorted `FileEntry` values, handling spaces in filenames and true sizes.
pub fn parse_ls_output(output: &str, base_path: &str) -> Vec<FileEntry> {
    let mut entries = Vec::new();

    for line in output.lines() {
        let line = line.trim_end_matches('\r').trim();
        if line.is_empty() || line.starts_with("total ") {
            continue;
        }

        let caps = iso_ls_re()
            .captures(line)
            .or_else(|| posix_ls_re().captures(line));

        let Some(caps) = caps else {
            continue;
        };

        let permissions = caps[1].to_string();
        let size_bytes = caps
            .get(2)
            .and_then(|m| m.as_str().parse::<u64>().ok())
            .unwrap_or(0);
        let modified = caps[3].to_string();
        let raw_name = caps[4].to_string();

        let is_symlink = permissions.starts_with('l');
        let (name, target) = if is_symlink {
            if let Some((n, t)) = raw_name.split_once(" -> ") {
                (n.to_string(), Some(t.to_string()))
            } else {
                (raw_name, None)
            }
        } else {
            (raw_name, None)
        };

        if name == "." || name == ".." || name.is_empty() {
            continue;
        }

        // Only treat directories and symlinks pointing to directory-like targets as dirs
        let is_dir = permissions.starts_with('d')
            || (is_symlink
                && target
                    .as_deref()
                    .is_some_and(|t| t.ends_with('/') || !Path::new(t).extension().is_some()));

        entries.push(FileEntry {
            path: join_remote_path(base_path, &name),
            name,
            is_dir,
            is_symlink,
            size_bytes,
            permissions,
            modified,
        });
    }

    entries.sort_by(|a, b| match (a.is_dir, b.is_dir) {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
    });

    entries
}

/// Lists files and directories in a given remote path on the watch
pub async fn list_remote_files(serial: &str, path: &str) -> Result<Vec<FileEntry>, String> {
    let clean_path = if path.trim().is_empty() {
        "/sdcard".to_string()
    } else {
        validate_remote_path(path)?
    };

    let output = run_adb_shell_args(serial, &["ls", "-la", &clean_path]).await?;
    Ok(parse_ls_output(&output, &clean_path))
}

/// Pushes a local file from PC to watch filesystem
pub async fn push_file(serial: &str, local_path: &str, remote_path: &str) -> Result<String, String> {
    let p = Path::new(local_path);
    if !p.exists() {
        return Err(format!("Local file does not exist: {}", local_path));
    }
    let clean_remote = validate_remote_path(remote_path)?;
    run_adb_device(serial, &["push", local_path, &clean_remote]).await
}

/// Pulls a remote file from watch filesystem to PC
pub async fn pull_file(serial: &str, remote_path: &str, local_path: &str) -> Result<String, String> {
    let clean_remote = validate_remote_path(remote_path)?;
    run_adb_device(serial, &["pull", &clean_remote, local_path]).await
}

/// Deletes a file or directory on the watch (blocks protected root/system paths).
pub async fn delete_remote(serial: &str, remote_path: &str) -> Result<String, String> {
    let clean_remote = validate_remote_path(remote_path)?;
    if is_protected_remote_path(&clean_remote) {
        return Err(format!(
            "Refusing to delete protected system path: '{}'",
            clean_remote
        ));
    }
    run_adb_shell_args(serial, &["rm", "-rf", "--", &clean_remote]).await
}

/// Creates a new directory on the watch
pub async fn make_remote_dir(serial: &str, remote_path: &str) -> Result<String, String> {
    let clean_remote = validate_remote_path(remote_path)?;
    run_adb_shell_args(serial, &["mkdir", "-p", "--", &clean_remote]).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_ls_output_spaces_and_sizes() {
        let sample = "\
total 48
drwxrwx--x 4 root sdcard_rw   4096 2025-03-12 10:22 .
drwxrwx--x 4 root sdcard_rw   4096 2025-03-12 10:22 ..
drwxrwx--x 2 root sdcard_rw   4096 2025-03-12 10:22 My Downloads
-rw-rw---- 1 u0_a123 media_rw 123456 2025-03-12 10:22:05 Watch Face Backup.zip
lrw-r--r-- 1 root root          20 2025-03-12 10:22 latest.apk -> /sdcard/Download/v2.apk
";
        let entries = parse_ls_output(sample, "/sdcard");
        assert_eq!(entries.len(), 3);

        // Directories sorted first
        assert_eq!(entries[0].name, "My Downloads");
        assert!(entries[0].is_dir);
        assert_eq!(entries[0].size_bytes, 4096);
        assert_eq!(entries[0].path, "/sdcard/My Downloads");

        assert_eq!(entries[1].name, "latest.apk");
        assert!(entries[1].is_symlink);
        assert!(!entries[1].is_dir);
        assert_eq!(entries[1].size_bytes, 20);

        assert_eq!(entries[2].name, "Watch Face Backup.zip");
        assert!(!entries[2].is_dir);
        assert_eq!(entries[2].size_bytes, 123456);
        assert_eq!(entries[2].modified, "2025-03-12 10:22:05");
    }

    #[test]
    fn test_parse_ls_output_posix_format() {
        let sample = "-rw-r--r-- 1 shell shell 98765 Mar 12 10:22 report final.txt\n";
        let entries = parse_ls_output(sample, "/sdcard/");
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].name, "report final.txt");
        assert_eq!(entries[0].size_bytes, 98765);
        assert_eq!(entries[0].path, "/sdcard/report final.txt");
    }
}
