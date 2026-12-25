import React, { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useLogStore } from "@/store/useLogStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { formatBytes } from "@/utils/format";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  Upload,
  FileCode,
  CheckCircle,
  XCircle,
  Clock,
  Trash2,
  Download,
  Package,
} from "lucide-react";
import { clsx } from "clsx";

export const SideloadView: React.FC = () => {
  const { t } = useTranslation();
  const activeSerial = useDeviceStore((s) => s.activeSerial);
  const {
    sideloadQueue,
    bundledApks,
    grantPermissionsOnInstall,
    isInstallingQueue,
    setGrantPermissionsOnInstall,
    fetchBundledApks,
    addToSideloadQueue,
    removeFromQueue,
    clearQueue,
    installQueueItem,
    installAllQueue,
    installBundledApk,
  } = useAppStore();

  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    fetchBundledApks();
  }, [fetchBundledApks]);

  // Use Tauri v2 native drag-and-drop events so we receive real filesystem paths.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    const setup = async () => {
      try {
        const webview = getCurrentWebview();
        const fn = await webview.onDragDropEvent((event) => {
          if (event.payload.type === "over" || event.payload.type === "enter") {
            setIsDragging(true);
          } else if (event.payload.type === "leave") {
            setIsDragging(false);
          } else if (event.payload.type === "drop") {
            setIsDragging(false);
            const droppedPaths = event.payload.paths.filter((p) =>
              p.toLowerCase().endsWith(".apk")
            );
            if (droppedPaths.length > 0) {
              addToSideloadQueue(
                droppedPaths.map((p) => ({
                  name: p.split(/[/\\]/).pop() || "app.apk",
                  path: p,
                  size: 0,
                }))
              );
            } else if (event.payload.paths.length > 0) {
              useLogStore
                .getState()
                .addLog("warn", "Only .apk files can be added to the sideload queue.");
            }
          }
        });
        if (cancelled) {
          fn();
        } else {
          unlisten = fn;
        }
      } catch (err) {
        console.error("Failed to attach drag-drop listener:", err);
      }
    };

    setup();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [addToSideloadQueue]);

  const handleBrowseFiles = async () => {
    try {
      const selected = await open({
        multiple: true,
        filters: [{ name: "Android Application Package", extensions: ["apk"] }],
      });

      if (selected) {
        const filePaths = Array.isArray(selected) ? selected : [selected];
        const newFiles = filePaths.map((p) => ({
          name: p.split(/[/\\]/).pop() || "app.apk",
          path: p,
          size: 0,
        }));
        addToSideloadQueue(newFiles);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `File dialog error: ${msg}`);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-zinc-100 tracking-tight">
            {t("sideload.title")}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">{t("sideload.description")}</p>
        </div>

        <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={grantPermissionsOnInstall}
            onChange={(e) => setGrantPermissionsOnInstall(e.target.checked)}
            className="w-3.5 h-3.5 rounded bg-zinc-950 border-zinc-700"
          />
          <span>Auto-grant runtime permissions (-g)</span>
        </label>
      </div>

      {/* Drop Zone (avoid nested clickable elements by making only the browse button trigger the dialog, or button styled card) */}
      <div
        className={clsx(
          "border border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center transition-all",
          isDragging
            ? "border-zinc-300 bg-zinc-800/50"
            : "border-zinc-800 hover:border-zinc-700 bg-zinc-900/60"
        )}
      >
        <div className="p-3 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 mb-2">
          <Upload className="w-6 h-6" />
        </div>
        <h3 className="text-xs font-semibold text-zinc-200">{t("sideload.dropzoneText")}</h3>
        <p className="text-[11px] text-zinc-500 mt-0.5 mb-3">
          Single or batch APK installation (*.apk)
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleBrowseFiles}
          leftIcon={<FileCode className="w-3.5 h-3.5" />}
        >
          {t("sideload.browseBtn")}
        </Button>
      </div>

      {/* Queue Section */}
      {sideloadQueue.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-zinc-400" />
              <h3 className="text-xs font-semibold text-zinc-200">
                {t("sideload.queueTitle")} ({sideloadQueue.length})
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                onClick={() => installAllQueue()}
                isLoading={isInstallingQueue}
                disabled={!activeSerial || isInstallingQueue}
              >
                {t("sideload.installAll")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => clearQueue()}
                disabled={isInstallingQueue}
                leftIcon={<Trash2 className="w-3 h-3" />}
              >
                {t("sideload.clearQueue")}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {sideloadQueue.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-zinc-950/60 border border-zinc-800"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileCode className="w-4 h-4 text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-200 truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 truncate">
                      {item.filePath}
                      {item.sizeBytes > 0 ? ` · ${formatBytes(item.sizeBytes)}` : ""}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {item.status === "pending" && (
                    <span className="flex items-center gap-1 text-[11px] text-zinc-400">
                      <Clock className="w-3 h-3" />
                      {t("sideload.statusPending")}
                    </span>
                  )}
                  {item.status === "installing" && (
                    <span className="flex items-center gap-1 text-[11px] text-blue-400 animate-pulse">
                      <Download className="w-3 h-3" />
                      {t("sideload.statusInstalling")}
                    </span>
                  )}
                  {item.status === "success" && (
                    <span className="flex items-center gap-1 text-[11px] text-emerald-400">
                      <CheckCircle className="w-3 h-3" />
                      {t("sideload.statusSuccess")}
                    </span>
                  )}
                  {item.status === "error" && (
                    <span
                      className="flex items-center gap-1 text-[11px] text-red-400 truncate max-w-xs"
                      title={item.errorMessage}
                    >
                      <XCircle className="w-3 h-3 shrink-0" />
                      {item.errorMessage || t("sideload.statusFailed")}
                    </span>
                  )}

                  {(item.status === "pending" || item.status === "error") && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => installQueueItem(item.id)}
                      disabled={!activeSerial}
                    >
                      {t("sideload.installBtn")}
                    </Button>
                  )}

                  <button
                    type="button"
                    onClick={() => removeFromQueue(item.id)}
                    disabled={item.status === "installing"}
                    className="p-1 rounded text-zinc-500 hover:text-red-400 disabled:opacity-40 transition-colors"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bundled Companion APKs */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm space-y-3">
        <div>
          <h3 className="text-xs font-semibold text-zinc-200">{t("sideload.bundledTitle")}</h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">{t("sideload.bundledDesc")}</p>
        </div>

        {bundledApks.length === 0 ? (
          <div className="text-xs text-zinc-500 italic py-4 text-center">
            No companion APKs found in Sideload_apks directory.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {bundledApks.map((apk) => (
              <div
                key={apk.path}
                className="p-3 rounded-lg bg-zinc-950/60 border border-zinc-800 flex flex-col justify-between hover:border-zinc-700 transition-colors"
              >
                <div className="flex items-start gap-2.5 mb-2.5">
                  <div className="p-2 rounded-md bg-zinc-800 border border-zinc-700 text-zinc-300 shrink-0">
                    <FileCode className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-semibold text-zinc-200 truncate">{apk.name}</h4>
                    <p className="text-[10px] font-mono text-zinc-400 truncate mt-0.5">
                      {apk.file_name}
                    </p>
                    <span className="text-[10px] text-zinc-500">{formatBytes(apk.size_bytes)}</span>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => installBundledApk(apk.path)}
                  disabled={!activeSerial}
                  leftIcon={<Download className="w-3 h-3" />}
                  className="w-full"
                >
                  {t("sideload.installBtn")}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
