import React, { useState } from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { BatteryGauge } from "@/components/watch/BatteryGauge";
import { DeviceCard } from "@/components/watch/DeviceCard";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { invoke } from "@tauri-apps/api/core";
import { useLogStore } from "@/store/useLogStore";
import {
  Tv,
  Camera,
  Download,
  Archive,
  RotateCw,
  AlertTriangle,
  WifiOff,
  Radio,
  ShieldAlert,
  Loader2,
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
  const [rebootMode, setRebootMode] = useState<string | null>(null);

  const activeDevice = devices.find((d) => d.serial === activeSerial);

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
        <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 mb-3 shadow-sm">
          <WifiOff className="w-10 h-10 text-zinc-500" />
        </div>
        <h2 className="text-base font-semibold text-zinc-100 tracking-tight">
          {t("app.noDevice")}
        </h2>
        <p className="text-xs text-zinc-400 max-w-sm mt-1 mb-5">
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
        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-900/50 text-amber-400 mb-3 shadow-sm">
          <ShieldAlert className="w-10 h-10" />
        </div>
        <h2 className="text-base font-semibold text-zinc-100 tracking-tight">
          {activeDevice.model || activeSerial} ({activeDevice.state})
        </h2>
        <p className="text-xs text-zinc-400 max-w-sm mt-1 mb-5">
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
            <Loader2 className="w-8 h-8 text-zinc-400 animate-spin mb-3" />
            <p className="text-xs text-zinc-400">Loading watch details...</p>
          </>
        ) : (
          <>
            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 mb-3">
              <AlertTriangle className="w-8 h-8 text-amber-400" />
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

  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <DeviceCard info={deviceInfo} />
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-col items-center justify-center shadow-sm">
          <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-3">
            {t("dashboard.battery")}
          </h3>
          <BatteryGauge
            level={deviceInfo.battery_level}
            status={deviceInfo.battery_status}
            temperature={deviceInfo.battery_temperature}
            isCharging={isCharging}
          />
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm">
        <h3 className="text-xs font-semibold text-zinc-200 mb-3">
          {t("dashboard.quickActions")}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Button
            variant="secondary"
            className="h-14 flex-col gap-1 text-xs"
            onClick={handleMirror}
          >
            <Tv className="w-4 h-4 text-zinc-300" />
            <span>{t("dashboard.mirrorScreen")}</span>
          </Button>

          <Button
            variant="secondary"
            className="h-14 flex-col gap-1 text-xs"
            onClick={() => setCurrentView("remote")}
          >
            <Camera className="w-4 h-4 text-zinc-300" />
            <span>{t("dashboard.takeScreenshot")}</span>
          </Button>

          <Button
            variant="secondary"
            className="h-14 flex-col gap-1 text-xs"
            onClick={() => setCurrentView("sideload")}
          >
            <Download className="w-4 h-4 text-zinc-300" />
            <span>{t("dashboard.openSideload")}</span>
          </Button>

          <Button
            variant="secondary"
            className="h-14 flex-col gap-1 text-xs"
            onClick={() => setCurrentView("backup")}
          >
            <Archive className="w-4 h-4 text-zinc-300" />
            <span>{t("dashboard.backupApps")}</span>
          </Button>
        </div>

        <div className="mt-4 pt-3.5 border-t border-zinc-800 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-400">
            {t("dashboard.rebootWatch")}:
          </span>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<RotateCw className="w-3 h-3" />}
            onClick={() => setRebootMode("system")}
          >
            Normal
          </Button>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<AlertTriangle className="w-3 h-3 text-amber-400" />}
            onClick={() => setRebootMode("recovery")}
          >
            {t("dashboard.rebootRecovery")}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<AlertTriangle className="w-3 h-3 text-red-400" />}
            onClick={() => setRebootMode("bootloader")}
          >
            {t("dashboard.rebootBootloader")}
          </Button>
        </div>
      </div>

      <Modal
        isOpen={rebootMode !== null}
        onClose={() => setRebootMode(null)}
        title={t("dashboard.rebootWatch")}
      >
        <div className="space-y-3.5">
          <p className="text-xs text-zinc-300">
            {t("dashboard.rebootConfirm")} ({rebootMode})
          </p>
          <div className="flex justify-end gap-2.5 pt-1">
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
