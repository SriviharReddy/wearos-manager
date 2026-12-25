import React, { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { BackupMetadata } from "@/types/adb";
import { formatBytes } from "@/utils/format";
import {
  Archive,
  RefreshCw,
  FolderArchive,
  Layers,
  ArrowUpRight,
  HardDrive,
  Trash2,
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
    <div className="flex-1 overflow-y-auto p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-100 tracking-tight">
            {t("backup.title")}
          </h2>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-zinc-200">
              {t("backup.snapshotsTitle")} ({backups.length})
            </h3>
            <button
              type="button"
              onClick={() => fetchBackups()}
              className="p-1 rounded text-zinc-400 hover:text-zinc-200"
              aria-label={t("app.refresh")}
            >
              <RefreshCw className={clsx("w-3.5 h-3.5", isLoadingBackups && "animate-spin")} />
            </button>
          </div>

          {backups.length === 0 ? (
            <div className="text-xs text-zinc-500 italic py-8 text-center bg-zinc-950/40 rounded-lg border border-zinc-800/60">
              {t("backup.snapshotsEmpty")}
            </div>
          ) : (
            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {backups.map((snap) => {
                const isSelected = selectedSnapshot?.folder_path === snap.folder_path;
                return (
                  <div
                    key={snap.folder_path}
                    onClick={() => handleSelectSnapshot(snap)}
                    className={clsx(
                      "p-3 rounded-lg border cursor-pointer transition-all",
                      isSelected
                        ? "bg-zinc-800 border-zinc-700 shadow-sm"
                        : "bg-zinc-950/60 border-zinc-800/80 hover:border-zinc-700"
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={clsx(
                          "p-1.5 rounded-md shrink-0",
                          isSelected ? "bg-zinc-700 text-zinc-100" : "bg-zinc-800 text-zinc-400"
                        )}
                      >
                        <FolderArchive className="w-4 h-4" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-medium text-zinc-200 truncate">
                          {snap.folder_name}
                        </h4>
                        {snap.device_model && (
                          <div className="text-[10px] text-zinc-500 truncate">
                            {snap.device_model}
                          </div>
                        )}
                        <div className="flex items-center gap-2.5 text-[11px] text-zinc-400 mt-0.5">
                          <span className="flex items-center gap-1">
                            <Layers className="w-3 h-3 text-zinc-400" />
                            {t("backup.appsCount", { count: snap.app_count })}
                          </span>
                          <span className="flex items-center gap-1">
                            <HardDrive className="w-3 h-3 text-zinc-500" />
                            {formatBytes(snap.size_bytes)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(snap);
                        }}
                        className="p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-zinc-800 transition-colors shrink-0"
                        title="Delete backup"
                        aria-label={`Delete ${snap.folder_name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm flex flex-col justify-between space-y-3">
          {selectedSnapshot ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800">
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-zinc-100">
                    {selectedSnapshot.folder_name}
                  </h3>
                  <p className="text-[11px] font-mono text-zinc-400 mt-0.5 break-all">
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
                    {t("backup.restoreSelected")} ({selectedPkgs.length})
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

              <div className="mt-3 space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                {selectedSnapshot.packages.map((pkg) => {
                  const isChecked = selectedPkgs.includes(pkg);
                  return (
                    <label
                      key={pkg}
                      className={clsx(
                        "flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors",
                        isChecked
                          ? "bg-zinc-800/80 border-zinc-700"
                          : "bg-zinc-950/40 border-zinc-800/60 opacity-60 hover:opacity-100"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleTogglePkg(pkg)}
                        className="rounded border-zinc-700 text-zinc-100 focus:ring-zinc-400 bg-zinc-900"
                      />
                      <span className="text-xs font-mono font-medium text-zinc-300 truncate">
                        {pkg}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-zinc-500">
              <Archive className="w-10 h-10 stroke-1 text-zinc-600 mb-2" />
              <p className="text-xs">
                Select a backup snapshot from the left list to view apps and restore them.
              </p>
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete Backup Snapshot"
      >
        <div className="space-y-3.5">
          <p className="text-xs text-zinc-300">
            Permanently delete backup{" "}
            <span className="font-mono text-zinc-100">{deleteTarget?.folder_name}</span>?
          </p>
          <div className="flex justify-end gap-2.5 pt-1">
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
