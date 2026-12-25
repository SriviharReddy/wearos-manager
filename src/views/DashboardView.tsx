import React, { useState } from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { BatteryGauge } from "@/components/watch/BatteryGauge";
import { DeviceCard } from "@/components/watch/DeviceCard";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { invoke } from "@tauri-apps/api/core";
import { useLogStore } from "@/store/useLogStore";
import { clsx } from "clsx";
import {
  Tv,
  Camera,
  Download,
  Archive,
  RotateCw,
  AlertTriangle,
  Radio,
  ShieldAlert,
  Loader2,
  ArrowUpRight,
  Terminal,
  Power,
} from "lucide-react";

export const DashboardView: React.FC = () => {
  const { t } = useTranslation();
  const {
    devices,
    activeSerial,
    deviceInfo,
    deviceInfoError,
    isLoadingInfo,
    refreshDeviceInfo,
    setCurrentView,
  } = useDeviceStore();
  const { logs, setOpen: setLogOpen } = useLogStore();
  const [rebootMode, setRebootMode] = useState<string | null>(null);

  const activeDevice = devices.find((d) => d.serial === activeSerial);
  const recentLogs = logs.slice(-5).reverse();

  const confirmReboot = async () => {
    if (!activeSerial || !rebootMode) return;
    const mode = rebootMode;
    setRebootMode(null);

    const cmdLabel = mode === "system" ? "adb reboot" : `adb reboot ${mode}`;
    useLogStore.getState().addLog("warn", `Triggering reboot: ${mode}...`, cmdLabel);
    try {
      await invoke("trigger_reboot", { serial: activeSerial, mode });
      useLogStore.getState().addLog("success", `Reboot command sent (${mode})`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Reboot failed: ${msg}`);
    }
  };

  const handleMirror = async () => {
    if (!activeSerial) return;
    try {
      await invoke("start_screen_mirror", { serial: activeSerial });
      useLogStore.getState().addLog("success", "Launched scrcpy mirror");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Mirror failed: ${msg}`);
    }
  };

  if (!activeSerial) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        {/* Minimalist watch silhouette */}
        <div className="w-24 h-24 rounded-full bg-surface border border-line-strong flex items-center justify-center shadow-elevated mb-5 relative">
          <div className="absolute -top-3 w-10 h-3 rounded-t-md bg-white/[0.04] border border-b-0 border-line" />
          <div className="absolute -bottom-3 w-10 h-3 rounded-b-md bg-white/[0.04] border border-t-0 border-line" />
          <div className="w-16 h-16 rounded-full border border-dashed border-white/[0.12] flex items-center justify-center">
            <Radio className="w-6 h-6 text-zinc-500" />
          </div>
        </div>
        <h2 className="text-base font-semibold text-zinc-100 tracking-tight">
          {t("app.noDevice")}
        </h2>
        <p className="text-xs text-zinc-400 max-w-sm mt-1.5 mb-6 leading-relaxed">
          {t("connect.description")}
        </p>
        <Button
          onClick={() => setCurrentView("connect")}
          variant="primary"
          leftIcon={<Radio className="w-3.5 h-3.5" />}
        >
          {t("connect.connectBtn")}
        </Button>
      </div>
    );
  }

  if (activeDevice && activeDevice.state !== "device") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/[0.1] border border-amber-500/[0.25] text-amber-400 flex items-center justify-center mb-4">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2 className="text-base font-semibold text-zinc-100 tracking-tight">
          {activeDevice.model || activeSerial}{" "}
          <span className="text-amber-400 font-mono text-sm">({activeDevice.state})</span>
        </h2>
        <p className="text-xs text-zinc-400 max-w-sm mt-1.5 mb-5 leading-relaxed">
          {activeDevice.state === "unauthorized"
            ? "Approve the USB/Wireless Debugging authorization prompt on your watch screen."
            : "This device is currently offline. Check Wi-Fi/USB connection and try reconnecting."}
        </p>
        <Button onClick={() => setCurrentView("connect")} variant="secondary">
          {t("nav.connect")}
        </Button>
      </div>
    );
  }

  if (!deviceInfo) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        {isLoadingInfo ? (
          <>
            <Loader2 className="w-7 h-7 text-zinc-400 animate-spin mb-3" />
            <p className="text-xs text-zinc-400">Reading watch telemetry...</p>
          </>
        ) : (
          <>
            <div className="w-12 h-12 rounded-2xl bg-surface border border-line text-amber-400 flex items-center justify-center mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-sm font-semibold text-zinc-100">Could not read watch details</h2>
            {deviceInfoError && (
              <p className="text-xs text-zinc-400 max-w-md mt-1 mb-4 font-mono">
                {deviceInfoError}
              </p>
            )}
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCw className="w-3.5 h-3.5" />}
              onClick={() => refreshDeviceInfo()}
            >
              {t("app.refresh")}
            </Button>
          </>
        )}
      </div>
    );
  }

  const batteryStatusLower = deviceInfo.battery_status.toLowerCase();
  const isCharging = batteryStatusLower === "charging" || batteryStatusLower === "full";

  const quickActions = [
    {
      label: t("dashboard.mirrorScreen"),
      hint: "Live scrcpy window",
      icon: Tv,
      onClick: handleMirror,
    },
    {
      label: t("dashboard.takeScreenshot"),
      hint: "Capture & save PNG",
      icon: Camera,
      onClick: () => setCurrentView("remote"),
    },
    {
      label: t("dashboard.openSideload"),
      hint: "Drag & drop APKs",
      icon: Download,
      onClick: () => setCurrentView("sideload"),
    },
    {
      label: t("dashboard.backupApps"),
      hint: "Extract snapshots",
      icon: Archive,
      onClick: () => setCurrentView("backup"),
    },
  ];

  const logDot = {
    info: "bg-sky-400",
    success: "bg-emerald-400",
    warn: "bg-amber-400",
    error: "bg-rose-400",
  };

  return (
    <div className="view-container">
      {/* Hero Watch Console */}
      <section className="panel p-6 grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-8 items-center">
        <DeviceCard info={deviceInfo} />
        <div className="lg:pl-8 lg:border-l border-line-subtle flex items-center justify-center">
          <BatteryGauge
            level={deviceInfo.battery_level}
            status={deviceInfo.battery_status}
            temperature={deviceInfo.battery_temperature}
            isCharging={isCharging}
          />
        </div>
      </section>

      {/* Quick Actions */}
      <section>
        <div className="section-kicker mb-2.5 px-0.5">{t("dashboard.quickActions")}</div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className="panel p-4 text-left hover:bg-surface-elevated hover:border-line-strong transition-all duration-150 group flex flex-col justify-between min-h-[104px]"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-8 h-8 rounded-xl bg-white/[0.05] border border-line flex items-center justify-center text-zinc-300 group-hover:text-white group-hover:bg-white/[0.08] transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
                <div className="mt-3">
                  <div className="text-[13px] font-medium text-zinc-100">{action.label}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">{action.hint}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Split: Power Controls & Live Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <section className="panel lg:col-span-2 flex flex-col">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <Power className="w-3.5 h-3.5 text-zinc-500" />
              <h3 className="text-xs font-semibold text-zinc-200">{t("dashboard.rebootWatch")}</h3>
            </div>
          </div>
          <div className="p-4 flex flex-col gap-2">
            <Button
              variant="secondary"
              className="justify-between w-full"
              leftIcon={<RotateCw className="w-3.5 h-3.5 text-zinc-400" />}
              rightIcon={<span className="text-[10px] font-mono text-zinc-500">adb reboot</span>}
              onClick={() => setRebootMode("system")}
            >
              Normal Reboot
            </Button>
            <Button
              variant="secondary"
              className="justify-between w-full"
              leftIcon={<AlertTriangle className="w-3.5 h-3.5 text-amber-400" />}
              rightIcon={<span className="text-[10px] font-mono text-zinc-500">recovery</span>}
              onClick={() => setRebootMode("recovery")}
            >
              {t("dashboard.rebootRecovery")}
            </Button>
            <Button
              variant="secondary"
              className="justify-between w-full"
              leftIcon={<AlertTriangle className="w-3.5 h-3.5 text-rose-400" />}
              rightIcon={<span className="text-[10px] font-mono text-zinc-500">bootloader</span>}
              onClick={() => setRebootMode("bootloader")}
            >
              {t("dashboard.rebootBootloader")}
            </Button>
          </div>
        </section>

        <section className="panel lg:col-span-3 flex flex-col min-w-0">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-zinc-500" />
              <h3 className="text-xs font-semibold text-zinc-200">Recent Activity</h3>
            </div>
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="text-[11px] text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              View all ({logs.length})
            </button>
          </div>
          <div className="divide-y divide-line-subtle px-5 py-1 flex-1">
            {recentLogs.map((entry) => (
              <div key={entry.id} className="flex items-center gap-3 py-2.5 text-xs min-w-0">
                <span className={clsx("w-1.5 h-1.5 rounded-full shrink-0", logDot[entry.level])} />
                <span className="text-zinc-300 truncate flex-1">{entry.message}</span>
                <span className="text-[10.5px] font-mono text-zinc-600 shrink-0 tabular-nums">
                  {entry.timestamp}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <Modal
        isOpen={rebootMode !== null}
        onClose={() => setRebootMode(null)}
        title={t("dashboard.rebootWatch")}
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-300">
            {t("dashboard.rebootConfirm")} ({rebootMode})
          </p>
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setRebootMode(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmReboot}>
              {t("dashboard.rebootWatch")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
