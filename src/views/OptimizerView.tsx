import React, { useCallback, useEffect, useState } from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { ToggleSwitch } from "@/components/common/ToggleSwitch";
import { invoke } from "@tauri-apps/api/core";
import { useLogStore } from "@/store/useLogStore";
import { AnimationScales } from "@/types/adb";
import { Zap, Gauge, Cpu, Trash2, ShieldCheck, CheckCircle2, BatteryCharging } from "lucide-react";

export const OptimizerView: React.FC = () => {
  const { t } = useTranslation();
  const activeSerial = useDeviceStore((s) => s.activeSerial);

  const [animScales, setAnimScales] = useState<AnimationScales | null>(null);
  const [dexoptMode, setDexoptMode] = useState<"speed-profile" | "everything" | null>(null);
  const [isCleaning, setIsCleaning] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [adaptiveEnabled, setAdaptiveEnabled] = useState<boolean>(true);
  const [cleanMessage, setCleanMessage] = useState<string | null>(null);
  const [dexoptMessage, setDexoptMessage] = useState<string | null>(null);

  const loadAnimScales = useCallback(async () => {
    if (!activeSerial) {
      setAnimScales(null);
      return;
    }
    try {
      const scales = await invoke<AnimationScales>("fetch_animation_scales", {
        serial: activeSerial,
      });
      setAnimScales(scales);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("warn", `Could not read animation scales: ${msg}`);
    }
  }, [activeSerial]);

  useEffect(() => {
    setCleanMessage(null);
    setDexoptMessage(null);
    loadAnimScales();
  }, [activeSerial, loadAnimScales]);

  const handleSetAnimationScale = async (scale: number) => {
    if (!activeSerial) return;
    try {
      await invoke("apply_animation_scales", { serial: activeSerial, scale });
      setAnimScales({
        window_animation_scale: scale,
        transition_animation_scale: scale,
        animator_duration_scale: scale,
      });
      useLogStore.getState().addLog("success", `Animation scale set to ${scale}x`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to set animation scale: ${msg}`);
    }
  };

  const handleRunDexopt = async (mode: "speed-profile" | "everything") => {
    if (!activeSerial || dexoptMode) return;
    setDexoptMode(mode);
    setDexoptMessage(null);
    useLogStore
      .getState()
      .addLog(
        "info",
        `Running ART Dexopt compilation (${mode})... This may take several minutes.`,
        `cmd package compile -m ${mode} -a`
      );

    try {
      const res = await invoke<string>("trigger_dexopt", {
        serial: activeSerial,
        mode,
        package: null,
      });
      useLogStore.getState().addLog("success", `Dexopt compilation finished: ${res}`);
      setDexoptMessage("ART Dexopt optimization completed successfully.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Dexopt failed: ${msg}`);
    } finally {
      setDexoptMode(null);
    }
  };

  const handleClearCache = async () => {
    if (!activeSerial) return;
    setIsCleaning(true);
    setCleanMessage(null);
    useLogStore.getState().addLog("info", "Trimming system and app caches...", "pm trim-caches");

    try {
      const message = await invoke<string>("trigger_clear_cache", { serial: activeSerial });
      useLogStore.getState().addLog("success", message);
      setCleanMessage(message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Cache cleanup failed: ${msg}`);
    } finally {
      setIsCleaning(false);
    }
  };

  const handleToggleAdaptiveBattery = async () => {
    if (!activeSerial) return;
    const next = !adaptiveEnabled;
    try {
      await invoke("apply_adaptive_battery", { serial: activeSerial, enabled: next });
      setAdaptiveEnabled(next);
      useLogStore
        .getState()
        .addLog("info", `Adaptive Battery: ${next ? "Enabled" : "Disabled"}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Adaptive Battery failed: ${msg}`);
    }
  };

  const handleApplyWatchOptimizations = async () => {
    if (!activeSerial) return;
    setIsOptimizing(true);
    useLogStore
      .getState()
      .addLog("info", "Applying Wear OS bloatware optimizations...", "pm disable-user");

    try {
      const disabled = await invoke<string[]>("trigger_watch_optimizations", {
        serial: activeSerial,
      });
      useLogStore
        .getState()
        .addLog(
          "success",
          disabled.length > 0
            ? `Disabled ${disabled.length} package(s): ${disabled.join(", ")}`
            : "No matching OEM bloatware packages were disabled."
        );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Optimization failed: ${msg}`);
    } finally {
      setIsOptimizing(false);
    }
  };

  return (
    <div className="view-container">
      <div>
        <h2 className="text-lg font-semibold text-zinc-50 tracking-tight">
          {t("optimizer.title")}
        </h2>
        <p className="text-xs text-zinc-400 mt-0.5">{t("optimizer.description")}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Animation Speed */}
        <section className="panel p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Gauge className="w-4 h-4 text-zinc-400" />
                <span>{t("optimizer.animTitle")}</span>
              </div>
              <span className="font-mono text-xs text-zinc-200 tabular-nums">
                {animScales?.window_animation_scale ?? "—"}x
              </span>
            </div>
            <p className="text-[11.5px] text-zinc-500">{t("optimizer.animDesc")}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { value: 1.0, label: t("optimizer.animNormal") },
              { value: 0.5, label: t("optimizer.animDouble") },
              { value: 0.25, label: t("optimizer.animFast") },
              { value: 0.0, label: t("optimizer.animOff") },
            ].map((opt) => (
              <Button
                key={opt.value}
                variant={animScales?.window_animation_scale === opt.value ? "primary" : "secondary"}
                size="sm"
                onClick={() => handleSetAnimationScale(opt.value)}
                disabled={!activeSerial}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </section>

        {/* Cache Cleaner */}
        <section className="panel p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <Trash2 className="w-4 h-4 text-zinc-400" />
              <span>{t("optimizer.cacheTitle")}</span>
            </div>
            <p className="text-[11.5px] text-zinc-500">{t("optimizer.cacheDesc")}</p>
          </div>

          {cleanMessage && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/[0.2] text-emerald-300 text-xs">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              <span>{cleanMessage}</span>
            </div>
          )}

          <Button
            variant="secondary"
            onClick={handleClearCache}
            isLoading={isCleaning}
            disabled={!activeSerial}
            leftIcon={<Trash2 className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {t("optimizer.cleanCacheBtn")}
          </Button>
        </section>

        {/* ART Dexopt */}
        <section className="panel p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <Cpu className="w-4 h-4 text-zinc-400" />
              <span>{t("optimizer.dexoptTitle")}</span>
            </div>
            <p className="text-[11.5px] text-zinc-500 leading-relaxed">
              {t("optimizer.dexoptDesc")} Full AOT compilation can take several minutes on a watch.
            </p>
          </div>

          {dexoptMessage && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/[0.2] text-emerald-300 text-xs">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              <span>{dexoptMessage}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleRunDexopt("speed-profile")}
              isLoading={dexoptMode === "speed-profile"}
              disabled={!activeSerial || dexoptMode !== null}
              leftIcon={<Zap className="w-3.5 h-3.5" />}
              className="flex-1"
            >
              Speed Profile
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleRunDexopt("everything")}
              isLoading={dexoptMode === "everything"}
              disabled={!activeSerial || dexoptMode !== null}
              className="flex-1"
            >
              Full AOT
            </Button>
          </div>
        </section>

        {/* Battery & OEM Tweaks */}
        <section className="panel p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <ShieldCheck className="w-4 h-4 text-zinc-400" />
              <span>{t("optimizer.oemTweaks")}</span>
            </div>
            <p className="text-[11.5px] text-zinc-500 leading-relaxed">
              Disables unused background services (Bixby wakeup, retail loops, OEM analytics) to
              extend battery life.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between py-2 border-y border-line-subtle">
              <span className="flex items-center gap-2 text-xs text-zinc-300">
                <BatteryCharging className="w-3.5 h-3.5 text-zinc-500" />
                {t("optimizer.adaptiveBattery")}
              </span>
              <ToggleSwitch
                checked={adaptiveEnabled}
                onChange={handleToggleAdaptiveBattery}
                disabled={!activeSerial}
                label={t("optimizer.adaptiveBattery")}
              />
            </div>

            <Button
              variant="secondary"
              className="w-full"
              onClick={handleApplyWatchOptimizations}
              isLoading={isOptimizing}
              disabled={!activeSerial}
              leftIcon={<Zap className="w-3.5 h-3.5 text-zinc-400" />}
            >
              {t("optimizer.applyTweaks")}
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
};
