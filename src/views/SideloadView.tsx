import React, { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useLogStore } from "@/store/useLogStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { ToggleSwitch } from "@/components/common/ToggleSwitch";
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
    <div className="view-container">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-50 tracking-tight">
            {t("sideload.title")}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">{t("sideload.description")}</p>
        </div>

        <label
          htmlFor="grant-perms-toggle"
          className="flex items-center gap-2.5 text-xs text-zinc-400 cursor-pointer shrink-0 select-none"
        >
          <span>Auto-grant permissions (-g)</span>
          <ToggleSwitch
            id="grant-perms-toggle"
            checked={grantPermissionsOnInstall}
            onChange={setGrantPermissionsOnInstall}
            label="Auto-grant runtime permissions"
          />
        </label>
      </div>

      {/* Tactile Drop Zone */}
      <div
        className={clsx(
          "rounded-2xl border border-dashed px-6 py-10 flex flex-col items-center justify-center text-center transition-all duration-200",
          isDragging
            ? "border-sky-400/70 bg-sky-500/[0.06] scale-[1.005]"
            : "border-white/[0.12] bg-surface/80 hover:border-white/[0.2]"
        )}
      >
        <div
          className={clsx(
            "w-12 h-12 rounded-2xl border flex items-center justify-center mb-3 transition-colors",
            isDragging
              ? "bg-sky-500/[0.15] border-sky-400/40 text-sky-300"
              : "bg-white/[0.04] border-line text-zinc-300"
          )}
        >
          <Upload className="w-5 h-5" />
        </div>
        <h3 className="text-[13px] font-medium text-zinc-100">{t("sideload.dropzoneText")}</h3>
        <p className="text-[11px] text-zinc-500 mt-1 mb-4">
          Single or batch Android package installation (*.apk)
        </p>
        <Button
          variant="primary"
          size="sm"
          onClick={handleBrowseFiles}
          leftIcon={<FileCode className="w-3.5 h-3.5" />}
        >
          {t("sideload.browseBtn")}
        </Button>
      </div>

      {/* Queue */}
      {sideloadQueue.length > 0 && (
        <section className="panel">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <Package className="w-3.5 h-3.5 text-zinc-500" />
              <h3 className="text-xs font-semibold text-zinc-200">{t("sideload.queueTitle")}</h3>
              <Badge>{sideloadQueue.length}</Badge>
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

          <div className="divide-y divide-line-subtle">
            {sideloadQueue.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-line flex items-center justify-center text-zinc-400 shrink-0">
                    <FileCode className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-100 truncate">{item.name}</div>
                    <div className="text-[10.5px] font-mono text-zinc-500 truncate mt-0.5 tabular-nums">
                      {item.filePath}
                      {item.sizeBytes > 0 ? ` · ${formatBytes(item.sizeBytes)}` : ""}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {item.status === "pending" && (
                    <Badge>
                      <Clock className="w-2.5 h-2.5" />
                      {t("sideload.statusPending")}
                    </Badge>
                  )}
                  {item.status === "installing" && (
                    <Badge variant="info">
                      <Download className="w-2.5 h-2.5 animate-pulse" />
                      {t("sideload.statusInstalling")}
                    </Badge>
                  )}
                  {item.status === "success" && (
                    <Badge variant="success">
                      <CheckCircle className="w-2.5 h-2.5" />
                      {t("sideload.statusSuccess")}
                    </Badge>
                  )}
                  {item.status === "error" && (
                    <span title={item.errorMessage}>
                      <Badge variant="danger" className="max-w-[200px] truncate">
                        <XCircle className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">
                          {item.errorMessage || t("sideload.statusFailed")}
                        </span>
                      </Badge>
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
                    className="p-1.5 rounded-lg text-zinc-600 hover:text-rose-400 hover:bg-white/[0.05] disabled:opacity-40 transition-colors"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Companion APKs */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h3 className="text-xs font-semibold text-zinc-200">{t("sideload.bundledTitle")}</h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">{t("sideload.bundledDesc")}</p>
          </div>
          <Badge>{bundledApks.length}</Badge>
        </div>

        {bundledApks.length === 0 ? (
          <div className="text-xs text-zinc-500 py-8 text-center">
            No companion APKs found in <span className="font-mono text-zinc-400">Sideload_apks</span>{" "}
            directory.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-line-subtle">
            {bundledApks.map((apk) => (
              <div
                key={apk.path}
                className="p-4 bg-surface flex flex-col justify-between gap-3 hover:bg-surface-elevated transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-line flex items-center justify-center text-zinc-300 shrink-0">
                    <FileCode className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-semibold text-zinc-100 truncate">{apk.name}</h4>
                    <p className="text-[10.5px] font-mono text-zinc-500 truncate mt-0.5">
                      {apk.file_name}
                    </p>
                    <span className="text-[10.5px] font-mono text-zinc-500 tabular-nums">
                      {formatBytes(apk.size_bytes)}
                    </span>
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
      </section>
    </div>
  );
};
