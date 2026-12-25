import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { ToggleSwitch } from "@/components/common/ToggleSwitch";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useLogStore } from "@/store/useLogStore";
import { DisplaySettings, AudioVibrationSettings } from "@/types/adb";
import {
  Sliders,
  Clock,
  Type,
  Maximize,
  Volume2,
  Bell,
  Vibrate,
  RefreshCw,
  Sun,
  Upload,
} from "lucide-react";
import { clsx } from "clsx";

export const CustomizerView: React.FC = () => {
  const { t } = useTranslation();
  const activeSerial = useDeviceStore((s) => s.activeSerial);

  const [activeTab, setActiveTab] = useState<"display" | "audio" | "vibration">("display");
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings | null>(null);
  const [audioSettings, setAudioSettings] = useState<AudioVibrationSettings | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [customDpi, setCustomDpi] = useState<number>(320);
  const [fontScale, setFontScale] = useState<number>(1.0);
  const [brightness, setBrightness] = useState<number>(128);
  const requestIdRef = useRef(0);

  const loadSettings = useCallback(async () => {
    if (!activeSerial) {
      setDisplaySettings(null);
      setAudioSettings(null);
      return;
    }
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    try {
      const [disp, aud] = await Promise.all([
        invoke<DisplaySettings>("fetch_display_settings", { serial: activeSerial }),
        invoke<AudioVibrationSettings>("fetch_audio_vibration", { serial: activeSerial }),
      ]);
      if (reqId === requestIdRef.current) {
        setDisplaySettings(disp);
        setCustomDpi(disp.density_dpi);
        setFontScale(disp.font_scale);
        setBrightness(disp.brightness_level);
        setAudioSettings(aud);
      }
    } catch (err: unknown) {
      if (reqId === requestIdRef.current) {
        const msg = err instanceof Error ? err.message : String(err);
        useLogStore.getState().addLog("error", `Failed to load settings: ${msg}`);
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [activeSerial]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSetTimeout = async (seconds: number) => {
    if (!activeSerial) return;
    try {
      await invoke("apply_screen_timeout", { serial: activeSerial, seconds });
      setDisplaySettings((prev) => (prev ? { ...prev, timeout_seconds: seconds } : prev));
      useLogStore.getState().addLog("success", `Screen timeout set to ${seconds}s`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to set timeout: ${msg}`);
    }
  };

  const handleApplyDpi = async (dpi: number) => {
    if (!activeSerial || !Number.isFinite(dpi) || dpi < 120 || dpi > 960) return;
    try {
      await invoke("apply_density", { serial: activeSerial, dpi });
      setCustomDpi(dpi);
      setDisplaySettings((prev) => (prev ? { ...prev, density_dpi: dpi } : prev));
      useLogStore.getState().addLog("success", `Density updated to ${dpi} DPI`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to set density: ${msg}`);
    }
  };

  const handleResetDpi = async () => {
    if (!activeSerial) return;
    try {
      await invoke("restore_density", { serial: activeSerial });
      setDisplaySettings((prev) => {
        if (!prev) return prev;
        setCustomDpi(prev.default_density_dpi);
        return { ...prev, density_dpi: prev.default_density_dpi };
      });
      useLogStore.getState().addLog("success", "Density reset to default DPI");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to reset density: ${msg}`);
    }
  };

  const handleApplyFontScale = async (scale: number) => {
    if (!activeSerial) return;
    try {
      await invoke("apply_font_scale", { serial: activeSerial, scale });
      setDisplaySettings((prev) => (prev ? { ...prev, font_scale: scale } : prev));
      useLogStore.getState().addLog("success", `Font scale set to ${scale.toFixed(2)}x`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to set font scale: ${msg}`);
    }
  };

  const handleApplyBrightness = async (level: number) => {
    if (!activeSerial) return;
    try {
      await invoke("apply_brightness", { serial: activeSerial, level });
      setDisplaySettings((prev) => (prev ? { ...prev, brightness_level: level } : prev));
      useLogStore.getState().addLog("success", `Brightness set to ${level}/255`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to set brightness: ${msg}`);
    }
  };

  const handleToggleDisplaySetting = async (
    key: "aod_enabled" | "auto_brightness_enabled" | "theater_mode_enabled" | "dev_options_enabled",
    command: string,
    label: string
  ) => {
    if (!activeSerial || !displaySettings) return;
    const next = !displaySettings[key];
    try {
      await invoke(command, { serial: activeSerial, enabled: next });
      setDisplaySettings((prev) => (prev ? { ...prev, [key]: next } : prev));
      useLogStore.getState().addLog("info", `${label}: ${next ? "Enabled" : "Disabled"}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to update ${label}: ${msg}`);
    }
  };

  const handleToggleAudioSetting = async (
    key: "ringtone_vibration" | "notification_vibration" | "haptic_feedback",
    command: string,
    label: string
  ) => {
    if (!activeSerial || !audioSettings) return;
    const next = !audioSettings[key];
    try {
      await invoke(command, { serial: activeSerial, enabled: next });
      setAudioSettings((prev) => (prev ? { ...prev, [key]: next } : prev));
      useLogStore.getState().addLog("info", `${label}: ${next ? "Enabled" : "Disabled"}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to update ${label}: ${msg}`);
    }
  };

  const handleUploadAudio = async (category: string) => {
    if (!activeSerial) return;
    try {
      const selected = await open({
        filters: [{ name: "Audio Files", extensions: ["mp3", "ogg", "wav", "m4a"] }],
      });
      if (selected && typeof selected === "string") {
        const res = await invoke<string>("send_audio_file", {
          serial: activeSerial,
          localPath: selected,
          category,
        });
        useLogStore.getState().addLog("success", res);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Audio upload error: ${msg}`);
    }
  };

  const displayToggles: {
    key: "aod_enabled" | "auto_brightness_enabled" | "theater_mode_enabled" | "dev_options_enabled";
    command: string;
    label: string;
    hint: string;
  }[] = [
    {
      key: "aod_enabled",
      command: "apply_aod",
      label: t("customizer.aod"),
      hint: "Keep ambient watchface visible",
    },
    {
      key: "auto_brightness_enabled",
      command: "apply_auto_brightness",
      label: t("customizer.autoBrightness"),
      hint: "Adjust automatically with ambient light sensor",
    },
    {
      key: "theater_mode_enabled",
      command: "apply_theater_mode",
      label: t("customizer.theaterMode"),
      hint: "Keep screen dark and disable tilt-to-wake",
    },
    {
      key: "dev_options_enabled",
      command: "apply_dev_options",
      label: t("customizer.devOptions"),
      hint: "Show Developer Options menu on watch",
    },
  ];

  const vibToggles: {
    key: "ringtone_vibration" | "notification_vibration" | "haptic_feedback";
    command: string;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      key: "ringtone_vibration",
      command: "apply_ringtone_vibration",
      label: t("customizer.ringtoneVib"),
      hint: "Vibrate during incoming call rings",
      icon: Vibrate,
    },
    {
      key: "notification_vibration",
      command: "apply_notification_vibration",
      label: t("customizer.notifVib"),
      hint: "Vibrate when new notifications arrive",
      icon: Bell,
    },
    {
      key: "haptic_feedback",
      command: "apply_haptic_feedback",
      label: t("customizer.hapticFeedback"),
      hint: "Tactile pulse on touches and hardware presses",
      icon: Sliders,
    },
  ];

  return (
    <div className="view-container">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-50 tracking-tight">
            {t("customizer.title")}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">{t("customizer.description")}</p>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => loadSettings()}
          isLoading={isLoading}
          disabled={!activeSerial}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          {t("app.refresh")}
        </Button>
      </div>

      {/* Segmented Tabs */}
      <div className="segmented-bar">
        {[
          { id: "display" as const, label: t("customizer.displayTab"), icon: Sliders },
          { id: "audio" as const, label: t("customizer.audioTab"), icon: Volume2 },
          { id: "vibration" as const, label: t("customizer.vibrationTab"), icon: Vibrate },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={clsx(
                "segmented-item",
                active ? "segmented-item-active" : "segmented-item-inactive"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "display" && (
        <div className="space-y-4">
          {/* Screen Timeout & Density */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <section className="panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Clock className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{t("customizer.timeout")}</span>
                </div>
                <span className="font-mono text-xs text-zinc-300 tabular-nums">
                  {displaySettings ? `${displaySettings.timeout_seconds}s` : "—"}
                </span>
              </div>
              <p className="text-[11.5px] text-zinc-500">{t("customizer.timeoutDesc")}</p>
              <div className="flex flex-wrap gap-1.5">
                {[15, 30, 60, 300, 600, 1800, 86400].map((sec) => (
                  <Button
                    key={sec}
                    size="sm"
                    variant={displaySettings?.timeout_seconds === sec ? "primary" : "secondary"}
                    onClick={() => handleSetTimeout(sec)}
                    disabled={!activeSerial}
                  >
                    {sec >= 3600 ? `${sec / 3600}h` : sec >= 60 ? `${sec / 60}m` : `${sec}s`}
                  </Button>
                ))}
              </div>
            </section>

            <section className="panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Maximize className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{t("customizer.density")}</span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleResetDpi}
                  disabled={!activeSerial}
                >
                  Reset ({displaySettings?.default_density_dpi ?? "—"})
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[280, 300, 320, 340, 360, 400].map((dpiVal) => (
                  <Button
                    key={dpiVal}
                    size="sm"
                    variant={displaySettings?.density_dpi === dpiVal ? "primary" : "secondary"}
                    onClick={() => handleApplyDpi(dpiVal)}
                    disabled={!activeSerial}
                  >
                    {dpiVal}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={120}
                  max={960}
                  value={customDpi}
                  onChange={(e) => setCustomDpi(parseInt(e.target.value, 10) || 320)}
                  disabled={!activeSerial}
                  aria-label="Custom DPI"
                  className="input-field font-mono w-24 py-1.5 tabular-nums"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleApplyDpi(customDpi)}
                  disabled={!activeSerial}
                >
                  Apply custom DPI
                </Button>
              </div>
            </section>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Type className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{t("customizer.fontScale")}</span>
                </div>
                <span className="font-mono text-xs text-zinc-100 tabular-nums">
                  {fontScale.toFixed(2)}x
                </span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="0.8"
                  max="1.5"
                  step="0.05"
                  value={fontScale}
                  onChange={(e) => setFontScale(parseFloat(e.target.value))}
                  disabled={!activeSerial}
                  aria-label={t("customizer.fontScale")}
                  className="studio-slider flex-1"
                />
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleApplyFontScale(fontScale)}
                  disabled={!activeSerial}
                >
                  Apply
                </Button>
              </div>
            </section>

            <section className="panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Sun className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{t("customizer.manualBrightness")}</span>
                </div>
                <span className="font-mono text-xs text-zinc-100 tabular-nums">
                  {brightness}/255
                </span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="0"
                  max="255"
                  step="1"
                  value={brightness}
                  onChange={(e) => setBrightness(parseInt(e.target.value, 10))}
                  disabled={!activeSerial}
                  aria-label={t("customizer.manualBrightness")}
                  className="studio-slider flex-1"
                />
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleApplyBrightness(brightness)}
                  disabled={!activeSerial}
                >
                  Apply
                </Button>
              </div>
            </section>
          </div>

          {/* Unified Toggles Panel */}
          <section className="panel divide-y divide-line-subtle">
            {displayToggles.map((item) => (
              <div key={item.key} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[13px] font-medium text-zinc-100">{item.label}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">{item.hint}</div>
                </div>
                <ToggleSwitch
                  checked={displaySettings?.[item.key] ?? false}
                  onChange={() =>
                    handleToggleDisplaySetting(item.key, item.command, item.label)
                  }
                  disabled={!activeSerial || !displaySettings}
                  label={item.label}
                />
              </div>
            ))}
          </section>
        </div>
      )}

      {activeTab === "audio" && (
        <div className="space-y-4">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h3 className="text-xs font-semibold text-zinc-200">
                  {t("customizer.uploadAudio")}
                </h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Push MP3, OGG, WAV, or M4A tones and register them with the watch media store.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line-subtle">
              {[
                {
                  category: "ringtone",
                  label: t("customizer.ringtone"),
                  dir: "/sdcard/Ringtones",
                  icon: Bell,
                },
                {
                  category: "notification",
                  label: t("customizer.notification"),
                  dir: "/sdcard/Notifications",
                  icon: Volume2,
                },
                {
                  category: "alarm",
                  label: t("customizer.alarm"),
                  dir: "/sdcard/Alarms",
                  icon: Clock,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.category}
                    type="button"
                    disabled={!activeSerial}
                    onClick={() => handleUploadAudio(item.category)}
                    className="p-6 flex flex-col items-center text-center gap-2 hover:bg-white/[0.03] disabled:opacity-40 disabled:cursor-not-allowed transition-colors group"
                  >
                    <div className="w-10 h-10 rounded-2xl bg-white/[0.04] border border-line flex items-center justify-center text-zinc-300 group-hover:text-white group-hover:border-line-strong transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-semibold text-zinc-100">{item.label}</div>
                    <div className="text-[10.5px] font-mono text-zinc-500">{item.dir}</div>
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-zinc-400 mt-1 group-hover:text-zinc-200">
                      <Upload className="w-3 h-3" /> Upload file
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {audioSettings && (
            <section className="panel divide-y divide-line-subtle">
              <div className="panel-header">
                <span className="section-kicker">Current Active Sound URIs</span>
              </div>
              {[
                { label: t("customizer.ringtone"), value: audioSettings.ringtone_uri },
                { label: t("customizer.notification"), value: audioSettings.notification_uri },
                { label: t("customizer.alarm"), value: audioSettings.alarm_uri },
              ].map((row) => (
                <div key={row.label} className="px-5 py-3 flex items-center justify-between gap-4">
                  <span className="text-xs text-zinc-400 shrink-0">{row.label}</span>
                  <span className="text-[11px] font-mono text-zinc-200 truncate select-text">
                    {row.value || "System default"}
                  </span>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {activeTab === "vibration" && (
        <section className="panel divide-y divide-line-subtle">
          {vibToggles.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.key} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-line flex items-center justify-center text-zinc-400 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-zinc-100">{item.label}</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">{item.hint}</div>
                  </div>
                </div>
                <ToggleSwitch
                  checked={audioSettings?.[item.key] ?? false}
                  onChange={() => handleToggleAudioSetting(item.key, item.command, item.label)}
                  disabled={!activeSerial || !audioSettings}
                  label={item.label}
                />
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
