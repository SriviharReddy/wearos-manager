import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { formatBytes } from "@/utils/format";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useLogStore } from "@/store/useLogStore";
import { FileEntry } from "@/types/adb";
import {
  Folder,
  File,
  Upload,
  Download,
  Trash2,
  FolderPlus,
  RefreshCw,
  Home,
  Music,
  Image as ImageIcon,
  ArrowUp,
  ChevronRight,
} from "lucide-react";
import { clsx } from "clsx";

function joinPath(base: string, segment: string): string {
  const cleanBase = base.replace(/\/+$/, "");
  return `${cleanBase}/${segment}`;
}

export const FilesView: React.FC = () => {
  const { t } = useTranslation();
  const activeSerial = useDeviceStore((s) => s.activeSerial);

  const [currentPath, setCurrentPath] = useState<string>("/sdcard");
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [newFolderOpen, setNewFolderOpen] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>("");
  const [deleteTarget, setDeleteTarget] = useState<FileEntry | null>(null);
  const requestIdRef = useRef(0);

  const loadFiles = useCallback(
    async (path: string) => {
      if (!activeSerial) {
        setFiles([]);
        return;
      }
      const reqId = ++requestIdRef.current;
      setIsLoading(true);
      try {
        const res = await invoke<FileEntry[]>("fetch_remote_files", {
          serial: activeSerial,
          path,
        });
        if (reqId === requestIdRef.current) {
          setFiles(res);
        }
      } catch (err: unknown) {
        if (reqId === requestIdRef.current) {
          const msg = err instanceof Error ? err.message : String(err);
          useLogStore.getState().addLog("error", `Failed to list files: ${msg}`);
          setFiles([]);
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [activeSerial]
  );

  useEffect(() => {
    loadFiles(currentPath);
  }, [currentPath, loadFiles]);

  const handleNavigate = (path: string) => {
    setCurrentPath(path);
  };

  const handleGoUp = () => {
    if (currentPath === "/" || currentPath === "/sdcard") return;
    const parts = currentPath.split("/").filter(Boolean);
    parts.pop();
    const parent = "/" + parts.join("/");
    setCurrentPath(parent || "/sdcard");
  };

  const handleUploadFile = async () => {
    if (!activeSerial) return;
    try {
      const selected = await open({ multiple: false });
      if (selected && typeof selected === "string") {
        const fileName = selected.split(/[/\\]/).pop() || "uploaded_file";
        const remoteDest = joinPath(currentPath, fileName);

        useLogStore
          .getState()
          .addLog("info", `Uploading ${fileName} to ${remoteDest}...`, "adb push");
        await invoke("upload_file_to_watch", {
          serial: activeSerial,
          localPath: selected,
          remotePath: remoteDest,
        });

        useLogStore.getState().addLog("success", `File uploaded to ${remoteDest}`);
        loadFiles(currentPath);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Upload failed: ${msg}`);
    }
  };

  const handleDownloadFile = async (entry: FileEntry) => {
    if (!activeSerial) return;
    try {
      const dest = await save({ defaultPath: entry.name });
      if (dest) {
        useLogStore
          .getState()
          .addLog("info", `Downloading ${entry.path} to ${dest}...`, "adb pull");
        await invoke("download_file_from_watch", {
          serial: activeSerial,
          remotePath: entry.path,
          localPath: dest,
        });

        useLogStore.getState().addLog("success", `Downloaded to ${dest}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Download failed: ${msg}`);
    }
  };

  const handleDelete = async () => {
    if (!activeSerial || !deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await invoke("remove_remote_file", {
        serial: activeSerial,
        remotePath: deleteTarget.path,
      });
      useLogStore.getState().addLog("success", `Deleted ${deleteTarget.path}`);
      setDeleteTarget(null);
      loadFiles(currentPath);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Delete failed: ${msg}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!activeSerial || !name) return;
    if (name.includes("/") || name === "." || name === "..") {
      useLogStore.getState().addLog("error", "Folder name cannot contain '/' or be '.' / '..'.");
      return;
    }

    const newPath = joinPath(currentPath, name);
    try {
      await invoke("create_remote_folder", {
        serial: activeSerial,
        remotePath: newPath,
      });
      useLogStore.getState().addLog("success", `Created directory ${newPath}`);
      setNewFolderName("");
      setNewFolderOpen(false);
      loadFiles(currentPath);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to create folder: ${msg}`);
    }
  };

  const pathParts = currentPath.split("/").filter(Boolean);

  const shortcuts = [
    { path: "/sdcard", label: "Storage", icon: Home },
    { path: "/sdcard/Download", label: "Downloads", icon: Download },
    { path: "/sdcard/Pictures", label: "Pictures", icon: ImageIcon },
    { path: "/sdcard/Music", label: "Music", icon: Music },
  ];

  return (
    <div className="view-container-fixed">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-lg font-semibold text-zinc-50 tracking-tight">{t("files.title")}</h2>
          <p className="text-xs text-zinc-400 mt-0.5">{t("files.description")}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setNewFolderOpen(true)}
            disabled={!activeSerial}
            leftIcon={<FolderPlus className="w-3.5 h-3.5" />}
          >
            {t("files.newFolderBtn")}
          </Button>

          <Button
            size="sm"
            variant="primary"
            onClick={handleUploadFile}
            disabled={!activeSerial}
            leftIcon={<Upload className="w-3.5 h-3.5" />}
          >
            {t("files.uploadBtn")}
          </Button>
        </div>
      </div>

      {/* Shortcuts */}
      <div className="flex items-center gap-2 overflow-x-auto shrink-0">
        <div className="segmented-bar">
          {shortcuts.map((s) => {
            const Icon = s.icon;
            const active = currentPath === s.path;
            return (
              <button
                key={s.path}
                type="button"
                onClick={() => handleNavigate(s.path)}
                className={clsx(
                  "segmented-item whitespace-nowrap",
                  active ? "segmented-item-active" : "segmented-item-inactive"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Explorer Panel */}
      <section className="panel flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Breadcrumb bar */}
        <div className="px-4 py-2.5 border-b border-line-subtle bg-canvas/40 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-0.5 text-xs font-mono overflow-x-auto min-w-0">
            <button
              type="button"
              onClick={handleGoUp}
              disabled={currentPath === "/sdcard"}
              className="p-1.5 mr-1 rounded-lg hover:bg-white/[0.06] disabled:opacity-35 text-zinc-400 transition-colors"
              title="Up one folder"
              aria-label="Up one folder"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>

            {pathParts.map((part, idx) => {
              const pathUpToHere = "/" + pathParts.slice(0, idx + 1).join("/");
              const isLast = idx === pathParts.length - 1;
              return (
                <React.Fragment key={pathUpToHere}>
                  <button
                    type="button"
                    onClick={() => handleNavigate(pathUpToHere)}
                    className={clsx(
                      "px-1.5 py-0.5 rounded-md transition-colors whitespace-nowrap",
                      isLast
                        ? "text-zinc-100 font-medium"
                        : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]"
                    )}
                  >
                    {part}
                  </button>
                  {!isLast && <ChevronRight className="w-3 h-3 text-zinc-700 shrink-0" />}
                </React.Fragment>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => loadFiles(currentPath)}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors shrink-0"
            title={t("files.refreshBtn")}
            aria-label={t("files.refreshBtn")}
          >
            <RefreshCw className={clsx("w-3.5 h-3.5", isLoading && "animate-spin")} />
          </button>
        </div>

        {/* Column Header */}
        <div className="px-5 py-2 border-b border-line-subtle grid grid-cols-[1fr_110px_88px_144px_68px] gap-4 items-center shrink-0">
          <span className="section-kicker">Name</span>
          <span className="section-kicker hidden md:block">Permissions</span>
          <span className="section-kicker text-right hidden sm:block pr-2">Size</span>
          <span className="section-kicker hidden lg:block">Modified</span>
          <span className="section-kicker text-right">Actions</span>
        </div>

        {/* File Rows */}
        <div className="flex-1 overflow-y-auto divide-y divide-line-subtle">
          {files.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Folder className="w-7 h-7 text-zinc-700 mb-2" />
              <p className="text-xs text-zinc-500">
                {isLoading ? "Reading directory..." : t("files.emptyFolder")}
              </p>
            </div>
          ) : (
            files.map((file) => (
              <div
                key={file.path}
                className="px-5 py-2.5 grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_88px_68px] md:grid-cols-[1fr_110px_88px_68px] lg:grid-cols-[1fr_110px_88px_144px_68px] gap-4 items-center hover:bg-white/[0.025] transition-colors group"
              >
                <button
                  type="button"
                  onClick={() => file.is_dir && handleNavigate(file.path)}
                  className={clsx(
                    "flex items-center gap-2.5 min-w-0 text-left",
                    file.is_dir ? "cursor-pointer" : "cursor-default"
                  )}
                >
                  {file.is_dir ? (
                    <Folder className="w-4 h-4 text-sky-400/90 fill-sky-400/15 shrink-0" />
                  ) : (
                    <File className="w-4 h-4 text-zinc-500 shrink-0" />
                  )}
                  <span className="text-[12.5px] font-medium text-zinc-200 group-hover:text-white truncate">
                    {file.name}
                  </span>
                </button>

                <span className="text-[11px] font-mono text-zinc-600 hidden md:block truncate">
                  {file.permissions}
                </span>

                <span className="text-[11px] font-mono text-zinc-400 text-right hidden sm:block tabular-nums">
                  {file.is_dir ? "—" : formatBytes(file.size_bytes)}
                </span>

                <span className="text-[11px] font-mono text-zinc-500 hidden lg:block truncate tabular-nums">
                  {file.modified}
                </span>

                <div className="flex items-center justify-end gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity">
                  {!file.is_dir && (
                    <button
                      type="button"
                      onClick={() => handleDownloadFile(file)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                      title={t("files.download")}
                      aria-label={`${t("files.download")} ${file.name}`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(file)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/[0.1] transition-colors"
                    title={t("files.delete")}
                    aria-label={`${t("files.delete")} ${file.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <Modal
        isOpen={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        title={t("files.newFolderBtn")}
      >
        <form onSubmit={handleCreateFolder} className="space-y-4">
          <div>
            <label htmlFor="new-folder-name" className="section-kicker block mb-1.5">
              Folder Name
            </label>
            <input
              id="new-folder-name"
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New Folder"
              className="input-field"
              required
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" onClick={() => setNewFolderOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Deletion"
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-300">
            {t("files.confirmDelete", { name: deleteTarget?.name })}
          </p>
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" isLoading={isDeleting} onClick={handleDelete}>
              Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
