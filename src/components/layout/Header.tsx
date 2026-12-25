import React, { useState } from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useLogStore } from "@/store/useLogStore";
import { changeLanguage } from "@/i18n/config";
import { useTranslation } from "react-i18next";
import { RefreshCw, Terminal, RotateCw, HelpCircle, ChevronDown } from "lucide-react";
import { AboutModal } from "@/components/common/AboutModal";
import { clsx } from "clsx";

export const Header: React.FC = () => {
  const { t, i18n } = useTranslation();
  const {
    currentView,
    devices,
    activeSerial,
    setActiveSerial,
    refreshDevices,
    isRefreshing,
    restartAdb,
    deviceInfo,
  } = useDeviceStore();
  const { toggleOpen, isOpen, logs } = useLogStore();
  const [aboutOpen, setAboutOpen] = useState(false);

  const hasErrorLogs = logs.some((l) => l.level === "error");
  const currentLang = i18n.language.startsWith("es") ? "es" : "en";
  const activeDevice = devices.find((d) => d.serial === activeSerial);

  const viewTitle = t(`nav.${currentView}`);

  return (
    <>
      <header className="h-[54px] bg-canvas/80 backdrop-blur-md border-b border-line flex items-center justify-between px-6 shrink-0 select-none">
        {/* Left: View title */}
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-[14px] font-semibold text-zinc-100 tracking-tight truncate">
            {viewTitle}
          </h2>
          {deviceInfo && (
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] text-zinc-500 font-mono truncate">
              <span className="text-zinc-700">/</span>
              <span className="truncate">{deviceInfo.model}</span>
            </span>
          )}
        </div>

        {/* Right: Device switcher & global controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Device Switcher Pill */}
          <div className="flex items-center bg-surface border border-line hover:border-line-strong rounded-xl px-2.5 h-8 gap-2 transition-colors">
            <span
              className={clsx(
                "w-1.5 h-1.5 rounded-full shrink-0",
                !activeSerial
                  ? "bg-zinc-600"
                  : activeDevice?.state === "device"
                  ? "bg-emerald-400"
                  : activeDevice?.state === "unauthorized"
                  ? "bg-amber-400"
                  : "bg-rose-400"
              )}
            />
            {devices.length > 0 ? (
              <div className="relative flex items-center">
                <select
                  id="device-select"
                  aria-label="Active watch"
                  value={activeSerial || ""}
                  onChange={(e) => setActiveSerial(e.target.value || null)}
                  className="appearance-none bg-transparent text-xs text-zinc-200 font-medium pr-4 focus:outline-none cursor-pointer max-w-[175px] truncate"
                >
                  {devices.map((d) => (
                    <option key={d.serial} value={d.serial} className="bg-surface-elevated text-zinc-100">
                      {d.model || d.serial}
                      {d.state !== "device" ? ` [${d.state}]` : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-zinc-500 pointer-events-none absolute right-0" />
              </div>
            ) : (
              <span className="text-xs text-zinc-500 pr-1">{t("app.noDevice")}</span>
            )}

            <button
              type="button"
              onClick={() => refreshDevices()}
              className="pl-1.5 border-l border-line text-zinc-500 hover:text-zinc-200 transition-colors"
              title={t("app.refresh")}
              aria-label={t("app.refresh")}
            >
              <RefreshCw className={clsx("w-3 h-3", isRefreshing && "animate-spin text-zinc-200")} />
            </button>
          </div>

          {/* Restart ADB */}
          <button
            type="button"
            onClick={() => restartAdb()}
            className="h-8 px-2.5 rounded-xl bg-surface hover:bg-surface-hover border border-line hover:border-line-strong text-zinc-400 hover:text-zinc-100 text-xs font-medium flex items-center gap-1.5 transition-colors"
            title={t("app.restartAdb")}
            aria-label={t("app.restartAdb")}
          >
            <RotateCw className="w-3 h-3" />
            <span className="hidden md:inline">ADB</span>
          </button>

          {/* Language Segmented Pill */}
          <div className="segmented-bar h-8 items-center" role="group" aria-label="Language">
            {(["en", "es"] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => changeLanguage(lang)}
                className={clsx(
                  "h-6 px-2 rounded-[8px] text-[10px] font-semibold uppercase tracking-wider transition-all",
                  currentLang === lang
                    ? "bg-surface-hover text-zinc-100 shadow-control"
                    : "text-zinc-500 hover:text-zinc-300"
                )}
              >
                {lang}
              </button>
            ))}
          </div>

          {/* Log Drawer Toggle */}
          <button
            type="button"
            onClick={() => toggleOpen()}
            className={clsx(
              "relative h-8 px-2.5 rounded-xl border transition-all flex items-center gap-1.5 text-xs font-medium",
              isOpen
                ? "bg-zinc-100 text-zinc-950 border-zinc-100"
                : "bg-surface hover:bg-surface-hover text-zinc-300 hover:text-white border-line hover:border-line-strong"
            )}
            title="Toggle ADB log drawer"
            aria-label="Toggle ADB log drawer"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t("app.terminal")}</span>
            {!isOpen && hasErrorLogs && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-400 ring-2 ring-canvas" />
            )}
          </button>

          {/* About */}
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            className="h-8 w-8 rounded-xl bg-surface hover:bg-surface-hover border border-line hover:border-line-strong text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition-colors"
            title="About WearOS Manager"
            aria-label="About WearOS Manager"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <AboutModal isOpen={aboutOpen} onClose={() => setAboutOpen(false)} />
    </>
  );
};
