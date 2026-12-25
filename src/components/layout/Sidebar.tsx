import React from "react";
import {
  LayoutDashboard,
  Wifi,
  Download,
  Trash2,
  Archive,
  Tv,
  Sliders,
  Zap,
  FolderOpen,
  Terminal,
  ChevronRight,
} from "lucide-react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { ViewType } from "@/types/adb";
import { useTranslation } from "react-i18next";
import { clsx } from "clsx";

interface NavItem {
  id: ViewType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const Sidebar: React.FC = () => {
  const { t } = useTranslation();
  const currentView = useDeviceStore((s) => s.currentView);
  const setCurrentView = useDeviceStore((s) => s.setCurrentView);
  const activeSerial = useDeviceStore((s) => s.activeSerial);
  const devices = useDeviceStore((s) => s.devices);
  const deviceInfo = useDeviceStore((s) => s.deviceInfo);

  const activeDevice = devices.find((d) => d.serial === activeSerial);
  const isReady = activeDevice?.state === "device";
  const statusDotClass = !activeSerial
    ? "bg-zinc-600"
    : isReady
    ? "bg-emerald-400"
    : activeDevice?.state === "unauthorized"
    ? "bg-amber-400"
    : "bg-rose-400";

  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: "Overview",
      items: [
        { id: "dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
        { id: "connect", label: t("nav.connect"), icon: Wifi },
      ],
    },
    {
      title: "Applications",
      items: [
        { id: "sideload", label: t("nav.sideload"), icon: Download },
        { id: "debloat", label: t("nav.debloat"), icon: Trash2 },
        { id: "backup", label: t("nav.backup"), icon: Archive },
      ],
    },
    {
      title: "Control & Tuning",
      items: [
        { id: "remote", label: t("nav.remote"), icon: Tv },
        { id: "customizer", label: t("nav.customizer"), icon: Sliders },
        { id: "optimizer", label: t("nav.optimizer"), icon: Zap },
      ],
    },
    {
      title: "Utilities",
      items: [
        { id: "files", label: t("nav.files"), icon: FolderOpen },
        { id: "console", label: t("nav.console"), icon: Terminal },
      ],
    },
  ];

  return (
    <aside className="w-[232px] bg-[#0e0e11]/95 border-r border-line flex flex-col justify-between shrink-0 select-none">
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand mark */}
        <div className="flex items-center gap-3 px-4 h-[54px] border-b border-line-subtle shrink-0">
          <div className="w-7 h-7 rounded-full bg-gradient-to-b from-zinc-700/80 to-zinc-900 border border-white/[0.12] flex items-center justify-center shadow-control shrink-0">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="5.5" stroke="#f4f4f5" strokeWidth="1.4" />
              <path d="M8 5.2V8L10 9.4" stroke="#34d399" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="6" y="0.7" width="4" height="1.6" rx="0.6" fill="#a1a1aa" />
              <rect x="6" y="13.7" width="4" height="1.6" rx="0.6" fill="#a1a1aa" />
            </svg>
          </div>
          <div className="min-w-0 leading-tight">
            <h1 className="font-semibold text-[13px] text-zinc-100 tracking-tight truncate">
              WearOS Manager
            </h1>
            <span className="text-[10px] text-zinc-500 font-mono">ADB Control Suite</span>
          </div>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {groups.map((group) => (
            <div key={group.title} className="space-y-0.5">
              <div className="px-2.5 pb-1 section-kicker">{group.title}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = currentView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentView(item.id)}
                    className={clsx(
                      "relative w-full flex items-center gap-2.5 px-2.5 py-[7px] rounded-lg text-[12.5px] transition-all duration-150 text-left group",
                      isActive
                        ? "bg-white/[0.075] text-zinc-50 font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                        : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.035]"
                    )}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-zinc-100" />
                    )}
                    <Icon
                      className={clsx(
                        "w-[15px] h-[15px] shrink-0 transition-colors",
                        isActive ? "text-zinc-100" : "text-zinc-500 group-hover:text-zinc-300"
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Interactive Device Status Dock */}
      <div className="p-2.5 border-t border-line-subtle shrink-0">
        <button
          type="button"
          onClick={() => setCurrentView("connect")}
          className="w-full p-2.5 rounded-xl bg-surface hover:bg-surface-elevated border border-line hover:border-line-strong transition-all duration-150 text-left group"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={clsx("w-2 h-2 rounded-full shrink-0", statusDotClass)} />
              <span className="text-xs font-medium text-zinc-200 truncate">
                {activeSerial
                  ? deviceInfo?.model || activeDevice?.model || activeDevice?.state || "Connected"
                  : t("app.noDevice")}
              </span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </div>

          {activeSerial ? (
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 tabular-nums">
                <span className="truncate pr-2">
                  {activeDevice?.is_wireless ? "Wi-Fi" : "USB"} · {activeDevice?.state}
                </span>
                {deviceInfo && <span className="text-zinc-300">{deviceInfo.battery_level}%</span>}
              </div>
              {deviceInfo && (
                <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className={clsx(
                      "h-full rounded-full transition-all duration-500",
                      deviceInfo.battery_level > 50
                        ? "bg-emerald-400"
                        : deviceInfo.battery_level > 20
                        ? "bg-amber-400"
                        : "bg-rose-400"
                    )}
                    style={{ width: `${Math.min(100, Math.max(0, deviceInfo.battery_level))}%` }}
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="text-[10px] text-zinc-500 mt-1">Click to pair or connect via ADB</p>
          )}
        </button>
      </div>
    </aside>
  );
};
