import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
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

  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-zinc-100 tracking-tight">
            {t("customizer.title")}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">{t("customizer.description")}</p>
        </div>

        <Button
          size="sm"
          variant="ghost"
          onClick={() => loadSettings()}
          isLoading={isLoading}
          disabled={!activeSerial}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          {t("app.refresh")}
        </Button>
      </div>

      <div className="flex items-center gap-1.5 border-b border-zinc-800 pb-2.5">
        <button
          type="button"
          onClick={() => setActiveTab("display")}
          className={clsx(
            "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
            activeTab === "display"
              ? "bg-zinc-800 text-zinc-100 border border-zinc-700"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60"
          )}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>{t("customizer.displayTab")}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("audio")}
          className={clsx(
            "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
            activeTab === "audio"
              ? "bg-zinc-800 text-zinc-100 border border-zinc-700"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60"
          )}
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>{t("customizer.audioTab")}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("vibration")}
          className={clsx(
            "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
            activeTab === "vibration"
              ? "bg-zinc-800 text-zinc-100 border border-zinc-700"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60"
          )}
        >
          <Vibrate className="w-3.5 h-3.5" />
          <span>{t("customizer.vibrationTab")}</span>
        </button>
      </div>

      {activeTab === "display" && (
        <div className="space-y-4">
          {/* Screen Timeout */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <Clock className="w-3.5 h-3.5 text-zinc-400" />
              <span>{t("customizer.timeout")}</span>
            </div>
            <p className="text-xs text-zinc-400">
              {t("customizer.timeoutDesc")} Current:{" "}
              <strong className="text-zinc-200 font-mono">
                {displaySettings?.timeout_seconds ?? "—"}s
              </strong>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[15, 30, 60, 300, 600, 1800].map((sec) => (
                <Button
                  key={sec}
                  size="sm"
                  variant={displaySettings?.timeout_seconds === sec ? "primary" : "secondary"}
                  onClick={() => handleSetTimeout(sec)}
                  disabled={!activeSerial}
                >
                  {sec >= 60 ? `${sec / 60}m` : `${sec}s`}
                </Button>
              ))}
              <Button
                size="sm"
                variant={displaySettings?.timeout_seconds === 86400 ? "primary" : "secondary"}
                onClick={() => handleSetTimeout(86400)}
                disabled={!activeSerial}
              >
                24h
              </Button>
            </div>
          </div>

          {/* Density (DPI) */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <Maximize className="w-3.5 h-3.5 text-zinc-400" />
                <span>{t("customizer.density")}</span>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleResetDpi}
                disabled={!activeSerial}
              >
                {t("customizer.resetDensity")} ({displaySettings?.default_density_dpi ?? "—"})
              </Button>
            </div>
            <p className="text-xs text-zinc-400">
              {t("customizer.densityDesc")} Current:{" "}
              <strong className="text-zinc-200 font-mono">
                {displaySettings?.density_dpi ?? "—"} DPI
              </strong>
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {[280, 300, 320, 340, 360, 400].map((dpiVal) => (
                <Button
                  key={dpiVal}
                  size="sm"
                  variant={displaySettings?.density_dpi === dpiVal ? "primary" : "secondary"}
                  onClick={() => handleApplyDpi(dpiVal)}
                  disabled={!activeSerial}
                >
                  {dpiVal} DPI
                </Button>
              ))}
              <div className="flex items-center gap-1.5 ml-auto">
                <input
                  type="number"
                  min={120}
                  max={960}
                  value={customDpi}
                  onChange={(e) => setCustomDpi(parseInt(e.target.value, 10) || 320)}
                  disabled={!activeSerial}
                  aria-label="Custom DPI"
                  className="w-20 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-xs font-mono text-zinc-100"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleApplyDpi(customDpi)}
                  disabled={!activeSerial}
                >
                  Apply
                </Button>
              </div>
            </div>
          </div>

          {/* Font Scale & Brightness */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <Type className="w-3.5 h-3.5 text-zinc-400" />
                <span>{t("customizer.fontScale")}</span>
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
                  className="flex-1 accent-zinc-200 cursor-pointer"
                />
                <span className="font-mono text-xs font-semibold text-zinc-200 w-10 text-right">
                  {fontScale.toFixed(2)}x
                </span>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleApplyFontScale(fontScale)}
                  disabled={!activeSerial}
                >
                  Apply
                </Button>
              </div>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <Sun className="w-3.5 h-3.5 text-zinc-400" />
                <span>{t("customizer.manualBrightness")}</span>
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
                  className="flex-1 accent-zinc-200 cursor-pointer"
                />
                <span className="font-mono text-xs font-semibold text-zinc-200 w-10 text-right">
                  {brightness}
                </span>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleApplyBrightness(brightness)}
                  disabled={!activeSerial}
                >
                  Apply
                </Button>
              </div>
            </div>
          </div>

          {/* Toggles Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 flex items-center justify-between cursor-pointer">
              <div>
                <div className="text-xs font-medium text-zinc-200">{t("customizer.aod")}</div>
                <div className="text-[11px] text-zinc-500">Keep watchface visible</div>
              </div>
              <input
                type="checkbox"
                checked={displaySettings?.aod_enabled ?? false}
                onChange={() =>
                  handleToggleDisplaySetting("aod_enabled", "apply_aod", "Always-On Display")
                }
                disabled={!activeSerial || !displaySettings}
                className="w-4 h-4 rounded text-zinc-100 focus:ring-zinc-400 bg-zinc-950 border-zinc-700 cursor-pointer"
              />
            </label>

            <label className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 flex items-center justify-between cursor-pointer">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  {t("customizer.autoBrightness")}
                </div>
                <div className="text-[11px] text-zinc-500">Ambient light sensor</div>
              </div>
              <input
                type="checkbox"
                checked={displaySettings?.auto_brightness_enabled ?? false}
                onChange={() =>
                  handleToggleDisplaySetting(
                    "auto_brightness_enabled",
                    "apply_auto_brightness",
                    "Auto Brightness"
                  )
                }
                disabled={!activeSerial || !displaySettings}
                className="w-4 h-4 rounded text-zinc-100 focus:ring-zinc-400 bg-zinc-950 border-zinc-700 cursor-pointer"
              />
            </label>

            <label className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 flex items-center justify-between cursor-pointer">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  {t("customizer.theaterMode")}
                </div>
                <div className="text-[11px] text-zinc-500">Silence screen and tilt-to-wake</div>
              </div>
              <input
                type="checkbox"
                checked={displaySettings?.theater_mode_enabled ?? false}
                onChange={() =>
                  handleToggleDisplaySetting(
                    "theater_mode_enabled",
                    "apply_theater_mode",
                    "Theater Mode"
                  )
                }
                disabled={!activeSerial || !displaySettings}
                className="w-4 h-4 rounded text-zinc-100 focus:ring-zinc-400 bg-zinc-950 border-zinc-700 cursor-pointer"
              />
            </label>

            <label className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 flex items-center justify-between cursor-pointer">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  {t("customizer.devOptions")}
                </div>
                <div className="text-[11px] text-zinc-500">Show in watch settings</div>
              </div>
              <input
                type="checkbox"
                checked={displaySettings?.dev_options_enabled ?? false}
                onChange={() =>
                  handleToggleDisplaySetting(
                    "dev_options_enabled",
                    "apply_dev_options",
                    "Developer Options"
                  )
                }
                disabled={!activeSerial || !displaySettings}
                className="w-4 h-4 rounded text-zinc-100 focus:ring-zinc-400 bg-zinc-950 border-zinc-700 cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {activeTab === "audio" && (
        <div className="space-y-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm space-y-3">
            <h3 className="text-xs font-semibold text-zinc-200">{t("customizer.uploadAudio")}</h3>
            <p className="text-xs text-zinc-400">
              Upload MP3/OGG/WAV/M4A sound files to watch folders and index them so you can select
              them in your watch sound settings.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Button
                variant="secondary"
                className="h-20 flex-col gap-1.5"
                onClick={() => handleUploadAudio("ringtone")}
                disabled={!activeSerial}
              >
                <Bell className="w-4 h-4 text-zinc-300" />
                <span className="text-xs font-medium">{t("customizer.ringtone")}</span>
                <span className="text-[10px] text-zinc-500">/sdcard/Ringtones</span>
              </Button>

              <Button
                variant="secondary"
                className="h-20 flex-col gap-1.5"
                onClick={() => handleUploadAudio("notification")}
                disabled={!activeSerial}
              >
                <Volume2 className="w-4 h-4 text-zinc-300" />
                <span className="text-xs font-medium">{t("customizer.notification")}</span>
                <span className="text-[10px] text-zinc-500">/sdcard/Notifications</span>
              </Button>

              <Button
                variant="secondary"
                className="h-20 flex-col gap-1.5"
                onClick={() => handleUploadAudio("alarm")}
                disabled={!activeSerial}
              >
                <Clock className="w-4 h-4 text-zinc-300" />
                <span className="text-xs font-medium">{t("customizer.alarm")}</span>
                <span className="text-[10px] text-zinc-500">/sdcard/Alarms</span>
              </Button>
            </div>

            {audioSettings && (
              <div className="pt-2 border-t border-zinc-800 space-y-1 text-[11px] font-mono text-zinc-400">
                <div className="truncate">
                  {t("customizer.ringtone")}: {audioSettings.ringtone_uri || "Default"}
                </div>
                <div className="truncate">
                  {t("customizer.notification")}: {audioSettings.notification_uri || "Default"}
                </div>
                <div className="truncate">
                  {t("customizer.alarm")}: {audioSettings.alarm_uri || "Default"}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "vibration" && (
        <div className="space-y-3">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 shadow-sm space-y-3">
            <h3 className="text-xs font-semibold text-zinc-200">{t("customizer.vibrationTab")}</h3>

            <div className="space-y-2">
              <label className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-lg border border-zinc-800 cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <Vibrate className="w-4 h-4 text-zinc-400" />
                  <div>
                    <div className="text-xs font-medium text-zinc-200">
                      {t("customizer.ringtoneVib")}
                    </div>
                    <div className="text-[11px] text-zinc-500">Vibrate during incoming call ring</div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={audioSettings?.ringtone_vibration ?? false}
                  onChange={() =>
                    handleToggleAudioSetting(
                      "ringtone_vibration",
                      "apply_ringtone_vibration",
                      "Call vibration"
                    )
                  }
                  disabled={!activeSerial || !audioSettings}
                  className="w-4 h-4 rounded text-zinc-100 focus:ring-zinc-400 bg-zinc-950 border-zinc-700 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-lg border border-zinc-800 cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <Bell className="w-4 h-4 text-zinc-400" />
                  <div>
                    <div className="text-xs font-medium text-zinc-200">
                      {t("customizer.notifVib")}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Vibrate when notifications arrive
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={audioSettings?.notification_vibration ?? false}
                  onChange={() =>
                    handleToggleAudioSetting(
                      "notification_vibration",
                      "apply_notification_vibration",
                      "Notification vibration"
                    )
                  }
                  disabled={!activeSerial || !audioSettings}
                  className="w-4 h-4 rounded text-zinc-100 focus:ring-zinc-400 bg-zinc-950 border-zinc-700 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-zinc-950/60 rounded-lg border border-zinc-800 cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <Sliders className="w-4 h-4 text-zinc-400" />
                  <div>
                    <div className="text-xs font-medium text-zinc-200">
                      {t("customizer.hapticFeedback")}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Haptic vibration on touches and button presses
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={audioSettings?.haptic_feedback ?? false}
                  onChange={() =>
                    handleToggleAudioSetting(
                      "haptic_feedback",
                      "apply_haptic_feedback",
                      "Haptic feedback"
                    )
                  }
                  disabled={!activeSerial || !audioSettings}
                  className="w-4 h-4 rounded text-zinc-100 focus:ring-zinc-400 bg-zinc-950 border-zinc-700 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
