import React from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useLogStore } from "@/store/useLogStore";
import { useTranslation } from "react-i18next";
import { Wifi, Usb, Cpu, Shield } from "lucide-react";

export const StatusBar: React.FC = () => {
  const { t } = useTranslation();
  const { activeSerial, devices, deviceInfo } = useDeviceStore();
  const { logs, toggleOpen } = useLogStore();

  const activeDevice = devices.find((d) => d.serial === activeSerial);
  const dotColor = !activeSerial
    ? "bg-zinc-600"
    : activeDevice?.state === "device"
    ? "bg-emerald-400"
    : activeDevice?.state === "unauthorized"
    ? "bg-amber-400"
    : "bg-rose-400";

  return (
    <footer className="h-7 bg-[#09090b] border-t border-line px-5 flex items-center justify-between text-[11px] font-mono text-zinc-500 shrink-0 select-none">
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-1.5 truncate">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
          <span className="text-zinc-400 truncate">
            {activeSerial
              ? activeDevice?.state === "device"
                ? `${deviceInfo?.model || activeDevice?.model || "Watch"}`
                : `${activeSerial} (${activeDevice?.state})`
              : t("app.noDevice")}
          </span>
        </div>

        {deviceInfo && (
          <>
            <span className="text-zinc-800">·</span>
            <div className="hidden sm:flex items-center gap-1.5 text-zinc-500 shrink-0">
              <Cpu className="w-3 h-3" />
              <span>Android {deviceInfo.android_version}</span>
            </div>
            <div className="hidden md:flex items-center gap-1.5 text-zinc-500 shrink-0">
              {activeDevice?.is_wireless ? (
                <Wifi className="w-3 h-3" />
              ) : (
                <Usb className="w-3 h-3" />
              )}
              <span className="tabular-nums">
                {deviceInfo.ip_address || (activeDevice?.is_wireless ? "Wi-Fi" : "USB")}
              </span>
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 text-[10px] shrink-0">
        <button
          type="button"
          onClick={toggleOpen}
          className="text-zinc-500 hover:text-zinc-300 transition-colors tabular-nums"
        >
          {logs.length} logs
        </button>
        <span className="text-zinc-800">·</span>
        <div className="flex items-center gap-1 text-zinc-500">
          <Shield className="w-3 h-3" />
          <span>ADB Mode</span>
        </div>
      </div>
    </footer>
  );
};
