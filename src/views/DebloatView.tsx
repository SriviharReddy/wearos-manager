import React, { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { ToggleSwitch } from "@/components/common/ToggleSwitch";
import { invoke } from "@tauri-apps/api/core";
import { useLogStore } from "@/store/useLogStore";
import { isCriticalPackage } from "@/utils/format";
import {
  Trash2,
  Search,
  RefreshCw,
  Play,
  Eraser,
  ShieldAlert,
  ExternalLink,
  Package,
  Square,
  X,
  Power,
} from "lucide-react";
import { clsx } from "clsx";

export const DebloatView: React.FC = () => {
  const { t } = useTranslation();
  const activeSerial = useDeviceStore((s) => s.activeSerial);
  const {
    packages,
    activeFilter,
    setFilter,
    searchTerm,
    setSearchTerm,
    fetchPackages,
    isLoadingPackages,
    uninstallPackage,
    togglePackageEnabled,
    clearPackageData,
    forceStopPackage,
    launchPackage,
  } = useAppStore();

  const [confirmPkg, setConfirmPkg] = useState<string | null>(null);
  const [confirmClearPkg, setConfirmClearPkg] = useState<string | null>(null);
  const [keepData, setKeepData] = useState<boolean>(false);

  useEffect(() => {
    fetchPackages();
  }, [activeSerial, fetchPackages]);

  const handleLaunchUad = async () => {
    try {
      await invoke("launch_uad");
      useLogStore.getState().addLog("success", "Launched Universal Android Debloater (UAD-NG)");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to launch UAD: ${msg}`);
    }
  };

  const filteredPackages = packages.filter((pkg) =>
    pkg.package_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filters = [
    { id: "user", label: t("debloat.filterUser") },
    { id: "playstore", label: t("debloat.filterPlayStore") },
    { id: "sideloaded", label: t("debloat.filterSideloaded") },
    { id: "system", label: t("debloat.filterSystem") },
    { id: "hidden", label: t("debloat.filterHidden") },
    { id: "all", label: t("debloat.filterAll") },
  ];

  const isCriticalConfirm = confirmPkg ? isCriticalPackage(confirmPkg) : false;

  return (
    <div className="view-container-fixed">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-lg font-semibold text-zinc-50 tracking-tight">
            {t("debloat.title")}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">{t("debloat.description")}</p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleLaunchUad}
          leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
        >
          Launch UAD-NG
        </Button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
        <div className="segmented-bar overflow-x-auto max-w-full">
          {filters.map((f) => {
            const isActive = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={clsx(
                  "segmented-item whitespace-nowrap",
                  isActive ? "segmented-item-active" : "segmented-item-inactive"
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 lg:w-80">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t("debloat.searchPlaceholder")}
              className="input-field pl-8 pr-8 py-1.5"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <Button
            size="icon"
            variant="secondary"
            onClick={() => fetchPackages()}
            disabled={!activeSerial}
            title={t("app.refresh")}
            aria-label={t("app.refresh")}
          >
            <RefreshCw className={clsx("w-3.5 h-3.5", isLoadingPackages && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Unified Package Ledger */}
      <section className="panel flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="panel-header shrink-0 py-2.5">
          <span className="section-kicker">Package Identifier</span>
          <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
            {filteredPackages.length} {filteredPackages.length === 1 ? "package" : "packages"}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-line-subtle">
          {filteredPackages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Package className="w-7 h-7 text-zinc-700 mb-2" />
              <p className="text-xs text-zinc-500">
                {isLoadingPackages ? "Loading packages from watch..." : "No matching packages."}
              </p>
            </div>
          ) : (
            filteredPackages.map((pkg) => (
              <div
                key={pkg.package_name}
                className="flex items-center justify-between gap-4 px-5 py-2.5 hover:bg-white/[0.025] transition-colors group"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={clsx(
                        "text-[12.5px] font-mono font-medium truncate select-text",
                        pkg.is_enabled ? "text-zinc-100" : "text-zinc-500 line-through"
                      )}
                    >
                      {pkg.package_name}
                    </span>
                    {pkg.is_system && <Badge>System</Badge>}
                    {pkg.is_play_store && <Badge variant="info">Play Store</Badge>}
                    {!pkg.is_enabled && <Badge variant="danger">Disabled</Badge>}
                  </div>
                  {pkg.apk_path && (
                    <p className="text-[10.5px] font-mono text-zinc-600 truncate mt-0.5 select-text">
                      {pkg.apk_path}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    disabled={!activeSerial}
                    onClick={() => launchPackage(pkg.package_name)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-300 hover:bg-emerald-500/[0.1] disabled:opacity-40 transition-colors"
                    title={t("debloat.launch")}
                    aria-label={`${t("debloat.launch")} ${pkg.package_name}`}
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={!activeSerial}
                    onClick={() => forceStopPackage(pkg.package_name)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-amber-300 hover:bg-amber-500/[0.1] disabled:opacity-40 transition-colors"
                    title={t("debloat.forceStop")}
                    aria-label={`${t("debloat.forceStop")} ${pkg.package_name}`}
                  >
                    <Square className="w-3 h-3" />
                  </button>

                  <button
                    type="button"
                    disabled={!activeSerial}
                    onClick={() => togglePackageEnabled(pkg.package_name, pkg.is_enabled)}
                    className={clsx(
                      "p-1.5 rounded-lg disabled:opacity-40 transition-colors",
                      pkg.is_enabled
                        ? "text-zinc-400 hover:text-amber-300 hover:bg-amber-500/[0.1]"
                        : "text-emerald-400 hover:bg-emerald-500/[0.1]"
                    )}
                    title={pkg.is_enabled ? t("debloat.disable") : t("debloat.enable")}
                    aria-label={`${pkg.is_enabled ? t("debloat.disable") : t("debloat.enable")} ${pkg.package_name}`}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={!activeSerial}
                    onClick={() => setConfirmClearPkg(pkg.package_name)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] disabled:opacity-40 transition-colors"
                    title={t("debloat.clearData")}
                    aria-label={`${t("debloat.clearData")} ${pkg.package_name}`}
                  >
                    <Eraser className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={!activeSerial}
                    onClick={() => {
                      setKeepData(false);
                      setConfirmPkg(pkg.package_name);
                    }}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-300 hover:bg-rose-500/[0.1] disabled:opacity-40 transition-colors"
                    title={t("debloat.uninstall")}
                    aria-label={`${t("debloat.uninstall")} ${pkg.package_name}`}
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
        isOpen={confirmPkg !== null}
        onClose={() => setConfirmPkg(null)}
        title="Confirm App Uninstallation"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 p-3 bg-rose-500/[0.08] border border-rose-500/[0.2] rounded-xl text-rose-200 text-xs">
            <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <div className="space-y-1">
              <div>{t("debloat.confirmUninstall", { package: confirmPkg })}</div>
              {isCriticalConfirm && (
                <div className="font-semibold text-amber-300">
                  Warning: Critical system package. Removing it may cause boot loops or break Wear
                  OS.
                </div>
              )}
            </div>
          </div>

          <label
            htmlFor="keep-data-switch"
            className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer py-1"
          >
            <span>Keep app data and cache (-k)</span>
            <ToggleSwitch
              id="keep-data-switch"
              checked={keepData}
              onChange={setKeepData}
              label="Keep app data and cache"
            />
          </label>

          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setConfirmPkg(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (confirmPkg) {
                  await uninstallPackage(confirmPkg, keepData);
                  setConfirmPkg(null);
                }
              }}
            >
              {t("debloat.uninstall")}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={confirmClearPkg !== null}
        onClose={() => setConfirmClearPkg(null)}
        title={t("debloat.clearData")}
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-300">
            This will permanently erase all app data, logins, and cache for{" "}
            <span className="font-mono text-zinc-100">{confirmClearPkg}</span>.
          </p>
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setConfirmClearPkg(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (confirmClearPkg) {
                  await clearPackageData(confirmClearPkg);
                  setConfirmClearPkg(null);
                }
              }}
            >
              {t("debloat.clearData")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
