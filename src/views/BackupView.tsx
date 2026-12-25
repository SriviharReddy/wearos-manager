import React, { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { BackupMetadata } from "@/types/adb";
import { formatBytes } from "@/utils/format";
import {
  Archive,
  RefreshCw,
  FolderArchive,
  ArrowUpRight,
  Trash2,
  Check,
} from "lucide-react";
import { clsx } from "clsx";

export const BackupView: React.FC = () => {
  const { t } = useTranslation();
  const activeSerial = useDeviceStore((s) => s.activeSerial);
  const {
    backups,
    fetchBackups,
    isLoadingBackups,
    isPerformingBackup,
    createBackup,
    deleteBackup,
    restoreBackup,
  } = useAppStore();

  const [selectedSnapshot, setSelectedSnapshot] = useState<BackupMetadata | null>(null);
  const [selectedPkgs, setSelectedPkgs] = useState<string[]>([]);
  const [isRestoring, setIsRestoring] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BackupMetadata | null>(null);

  useEffect(() => {
    fetchBackups();
  }, [fetchBackups]);

  useEffect(() => {
    if (selectedSnapshot && !backups.some((b) => b.folder_path === selectedSnapshot.folder_path)) {
      setSelectedSnapshot(null);
      setSelectedPkgs([]);
    }
  }, [backups, selectedSnapshot]);

  const handleSelectSnapshot = (snap: BackupMetadata) => {
    setSelectedSnapshot(snap);
    setSelectedPkgs(snap.packages);
  };

  const handleTogglePkg = (pkg: string) => {
    setSelectedPkgs((prev) =>
      prev.includes(pkg) ? prev.filter((p) => p !== pkg) : [...prev, pkg]
    );
  };

  const handleSelectAll = () => {
    if (!selectedSnapshot) return;
    if (selectedPkgs.length === selectedSnapshot.packages.length) {
      setSelectedPkgs([]);
    } else {
      setSelectedPkgs(selectedSnapshot.packages);
    }
  };

  const handleRestore = async (full: boolean) => {
    if (!selectedSnapshot || !activeSerial || isRestoring) return;
    setIsRestoring(true);
    try {
      const pkgsToRestore = full ? undefined : selectedPkgs;
      await restoreBackup(selectedSnapshot.folder_path, pkgsToRestore);
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="view-container-fixed">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-lg font-semibold text-zinc-50 tracking-tight">{t("backup.title")}</h2>
          <p className="text-xs text-zinc-400 mt-0.5">{t("backup.description")}</p>
        </div>

        <Button
          variant="primary"
          onClick={() => createBackup()}
          isLoading={isPerformingBackup}
          disabled={!activeSerial || isPerformingBackup}
          leftIcon={<Archive className="w-3.5 h-3.5" />}
        >
          {t("backup.backupAllBtn")}
        </Button>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 min-h-0">
        {/* Left: Snapshots */}
        <section className="panel flex flex-col min-h-0 overflow-hidden">
          <div className="panel-header shrink-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold text-zinc-200">{t("backup.snapshotsTitle")}</h3>
              <Badge>{backups.length}</Badge>
            </div>
            <button
              type="button"
              onClick={() => fetchBackups()}
              className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition-colors"
              aria-label={t("app.refresh")}
            >
              <RefreshCw className={clsx("w-3.5 h-3.5", isLoadingBackups && "animate-spin")} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-line-subtle">
            {backups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
                <FolderArchive className="w-7 h-7 text-zinc-700 mb-2" />
                <p className="text-xs text-zinc-500">{t("backup.snapshotsEmpty")}</p>
              </div>
            ) : (
              backups.map((snap) => {
                const isSelected = selectedSnapshot?.folder_path === snap.folder_path;
                return (
                  <div
                    key={snap.folder_path}
                    onClick={() => handleSelectSnapshot(snap)}
                    className={clsx(
                      "px-4 py-3 cursor-pointer transition-colors relative flex items-start gap-3",
                      isSelected ? "bg-white/[0.06]" : "hover:bg-white/[0.025]"
                    )}
                  >
                    {isSelected && (
                      <span className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-full bg-zinc-100" />
                    )}
                    <div
                      className={clsx(
                        "w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5",
                        isSelected
                          ? "bg-white/[0.08] border-white/[0.14] text-zinc-100"
                          : "bg-white/[0.03] border-line text-zinc-500"
                      )}
                    >
                      <FolderArchive className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-medium text-zinc-100 truncate">
                        {snap.folder_name}
                      </h4>
                      {snap.device_model && (
                        <div className="text-[10.5px] text-zinc-500 truncate mt-0.5">
                          {snap.device_model}
                        </div>
                      )}
                      <div className="text-[10.5px] font-mono text-zinc-500 mt-1 tabular-nums">
                        {t("backup.appsCount", { count: snap.app_count })} ·{" "}
                        {formatBytes(snap.size_bytes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(snap);
                      }}
                      className="p-1 rounded-lg text-zinc-600 hover:text-rose-400 hover:bg-white/[0.05] transition-colors shrink-0"
                      title="Delete backup"
                      aria-label={`Delete ${snap.folder_name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Detail */}
        <section className="panel lg:col-span-2 flex flex-col min-h-0 overflow-hidden">
          {selectedSnapshot ? (
            <>
              <div className="panel-header shrink-0 flex-wrap">
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-zinc-100 truncate">
                    {selectedSnapshot.folder_name}
                  </h3>
                  <p className="text-[10.5px] font-mono text-zinc-500 mt-0.5 truncate select-text">
                    {selectedSnapshot.folder_path}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleRestore(false)}
                    isLoading={isRestoring}
                    disabled={!activeSerial || selectedPkgs.length === 0 || isRestoring}
                  >
                    Restore ({selectedPkgs.length})
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => handleRestore(true)}
                    isLoading={isRestoring}
                    disabled={!activeSerial || isRestoring}
                    leftIcon={<ArrowUpRight className="w-3.5 h-3.5" />}
                  >
                    {t("backup.restoreAll")}
                  </Button>
                </div>
              </div>

              <div className="px-5 py-2 border-b border-line-subtle flex items-center justify-between shrink-0 bg-canvas/30">
                <span className="section-kicker">
                  {selectedPkgs.length} / {selectedSnapshot.packages.length} selected
                </span>
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-[11px] text-zinc-400 hover:text-zinc-100 transition-colors"
                >
                  {selectedPkgs.length === selectedSnapshot.packages.length
                    ? "Deselect all"
                    : "Select all"}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-line-subtle">
                {selectedSnapshot.packages.map((pkg) => {
                  const isChecked = selectedPkgs.includes(pkg);
                  return (
                    <label
                      key={pkg}
                      className="flex items-center gap-3 px-5 py-2.5 cursor-pointer hover:bg-white/[0.025] transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleTogglePkg(pkg)}
                        className="sr-only"
                      />
                      <span
                        className={clsx(
                          "w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors",
                          isChecked
                            ? "bg-zinc-100 border-zinc-100 text-zinc-950"
                            : "bg-canvas border-white/[0.18]"
                        )}
                      >
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span
                        className={clsx(
                          "text-[12.5px] font-mono truncate select-text",
                          isChecked ? "text-zinc-100" : "text-zinc-500"
                        )}
                      >
                        {pkg}
                      </span>
                    </label>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.03] border border-line flex items-center justify-center mb-3">
                <Archive className="w-5 h-5 text-zinc-600" />
              </div>
              <p className="text-xs text-zinc-500 max-w-xs">
                Select a backup snapshot from the left to inspect its packages and restore apps.
              </p>
            </div>
          )}
        </section>
      </div>

      <Modal
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete Backup Snapshot"
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-300">
            Permanently delete backup{" "}
            <span className="font-mono text-zinc-100">{deleteTarget?.folder_name}</span>?
          </p>
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (deleteTarget) {
                  await deleteBackup(deleteTarget.folder_path);
                  setDeleteTarget(null);
                }
              }}
            >
              Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
