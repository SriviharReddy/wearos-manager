import React from "react";
import {
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Home,
  Power,
  Volume2,
  Volume1,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useLogStore } from "@/store/useLogStore";
import { useTranslation } from "react-i18next";

export const DpadController: React.FC = () => {
  const { t } = useTranslation();
  const serial = useDeviceStore((s) => s.activeSerial);

  const sendKey = async (keycode: number, name: string) => {
    if (!serial) return;
    try {
      await invoke("send_remote_key", { serial, keycode });
      useLogStore
        .getState()
        .addLog("info", `Key event: ${name} (code ${keycode})`, `input keyevent ${keycode}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to send key: ${msg}`);
    }
  };

  const navBtn =
    "h-9 px-3.5 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line hover:border-line-strong text-zinc-300 hover:text-white active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed transition-all text-xs font-medium flex items-center gap-1.5 shadow-control";

  const dirBtn =
    "w-12 h-12 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] active:bg-white/[0.12] active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed transition-all";

  return (
    <div className="flex flex-col items-center gap-6 select-none py-2">
      {/* Hardware top row: Power & Volume */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={!serial}
          onClick={() => sendKey(26, "POWER")}
          className={navBtn}
          title={t("remote.powerKey")}
          aria-label={t("remote.powerKey")}
        >
          <Power className="w-3.5 h-3.5 text-rose-400" />
          <span>{t("remote.powerKey")}</span>
        </button>

        <div className="inline-flex items-center h-9 p-0.5 rounded-xl bg-canvas border border-line">
          <button
            type="button"
            disabled={!serial}
            onClick={() => sendKey(24, "VOLUME_UP")}
            className="h-7 w-9 rounded-[9px] flex items-center justify-center text-zinc-400 hover:text-white hover:bg-surface-hover disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
            title="Volume Up"
            aria-label="Volume Up"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-line" />
          <button
            type="button"
            disabled={!serial}
            onClick={() => sendKey(25, "VOLUME_DOWN")}
            className="h-7 w-9 rounded-[9px] flex items-center justify-center text-zinc-400 hover:text-white hover:bg-surface-hover disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
            title="Volume Down"
            aria-label="Volume Down"
          >
            <Volume1 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Circular Tactile Dial Pad */}
      <div className="relative w-56 h-56 rounded-full bg-gradient-to-b from-[#1a1a20] to-[#0f0f12] border border-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_40px_-14px_rgba(0,0,0,0.85)] flex items-center justify-center">
        {/* Subtle inner groove */}
        <div className="absolute inset-3 rounded-full border border-white/[0.04] pointer-events-none" />

        <div className="absolute top-3 left-1/2 -translate-x-1/2">
          <button
            type="button"
            disabled={!serial}
            onClick={() => sendKey(19, "DPAD_UP")}
            className={dirBtn}
            title="Up"
            aria-label="Up"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
        </div>

        <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
          <button
            type="button"
            disabled={!serial}
            onClick={() => sendKey(20, "DPAD_DOWN")}
            className={dirBtn}
            title="Down"
            aria-label="Down"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>

        <div className="absolute left-3 top-1/2 -translate-y-1/2">
          <button
            type="button"
            disabled={!serial}
            onClick={() => sendKey(21, "DPAD_LEFT")}
            className={dirBtn}
            title="Left"
            aria-label="Left"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          <button
            type="button"
            disabled={!serial}
            onClick={() => sendKey(22, "DPAD_RIGHT")}
            className={dirBtn}
            title="Right"
            aria-label="Right"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Center OK button */}
        <button
          type="button"
          disabled={!serial}
          onClick={() => sendKey(23, "DPAD_CENTER")}
          className="w-20 h-20 rounded-full bg-gradient-to-b from-zinc-700/70 to-zinc-900 border border-white/[0.14] hover:border-white/[0.26] active:scale-95 text-zinc-100 text-[11px] font-semibold uppercase tracking-[0.14em] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_16px_rgba(0,0,0,0.6)] disabled:opacity-35 disabled:cursor-not-allowed transition-all"
          title={t("remote.centerKey")}
          aria-label={t("remote.centerKey")}
        >
          OK
        </button>
      </div>

      {/* Bottom navigation */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={!serial}
          onClick={() => sendKey(4, "BACK")}
          className={navBtn}
          title={t("remote.backKey")}
          aria-label={t("remote.backKey")}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t("remote.backKey")}</span>
        </button>

        <button
          type="button"
          disabled={!serial}
          onClick={() => sendKey(3, "HOME")}
          className={navBtn}
          title={t("remote.homeKey")}
          aria-label={t("remote.homeKey")}
        >
          <Home className="w-3.5 h-3.5" />
          <span>{t("remote.homeKey")}</span>
        </button>
      </div>
    </div>
  );
};
