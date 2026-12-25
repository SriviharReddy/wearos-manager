import React from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Wifi, Cpu, Shield } from "lucide-react";

export const StatusBar: React.FC = () => {
  const { t } = useTranslation();
  const { activeSerial, devices, deviceInfo } = useDeviceStore();

  const activeDevice = devices.find((d) => d.serial === activeSerial);
  const dotColor = !activeSerial
    ? "bg-zinc-600"
    : activeDevice?.state === "device"
    ? "bg-emerald-500"
    : activeDevice?.state === "unauthorized"
    ? "bg-amber-400"
    : "bg-rose-500";

  return (
    <footer className="h-6 bg-zinc-950 border-t border-zinc-800/80 px-4 flex items-center justify-between text-[11px] font-mono text-zinc-500 shrink-0 select-none">
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-1.5 truncate">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
          <span className="text-zinc-400 truncate">
            {activeSerial
              ? `${deviceInfo?.model || activeDevice?.model || "Device"} (${activeSerial})`
              : t("app.noDevice")}
          </span>
        </div>

        {deviceInfo && (
          <>
            <div className="hidden sm:flex items-center gap-1 text-zinc-400 shrink-0">
              <Cpu className="w-3 h-3 text-zinc-400" />
              <span>Android {deviceInfo.android_version}</span>
            </div>
            <div className="hidden md:flex items-center gap-1 text-zinc-400 shrink-0">
              <Wifi className="w-3 h-3 text-zinc-400" />
              <span>{deviceInfo.ip_address || (activeDevice?.is_wireless ? "Wi-Fi" : "USB")}</span>
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 text-[10px] shrink-0">
        <span className="text-zinc-600">WearOS Manager</span>
        <div className="flex items-center gap-1 text-zinc-400">
          <Shield className="w-3 h-3" />
          <span>ADB Mode</span>
        </div>
      </div>
    </footer>
  );
};
