import React, { useEffect, useRef, useState } from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { DpadController } from "@/components/watch/DpadController";
import { decodeBase64ToBytes } from "@/utils/format";
import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { useLogStore } from "@/store/useLogStore";
import {
  Tv,
  Camera,
  Download,
  Copy,
  Check,
  Send,
  ExternalLink,
  Keyboard,
} from "lucide-react";

export const RemoteMirrorView: React.FC = () => {
  const { t } = useTranslation();
  const activeSerial = useDeviceStore((s) => s.activeSerial);

  const [screenshotData, setScreenshotData] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [isSendingText, setIsSendingText] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleLaunchMirror = async () => {
    if (!activeSerial) return;
    try {
      await invoke("start_screen_mirror", { serial: activeSerial });
      useLogStore.getState().addLog("success", "Launched scrcpy watch mirror");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to launch scrcpy: ${msg}`);
    }
  };

  const handleCaptureScreenshot = async () => {
    if (!activeSerial) return;
    setIsCapturing(true);
    useLogStore.getState().addLog("info", "Capturing watch screenshot...", "screencap -p");
    try {
      const base64Data = await invoke<string>("capture_screen", { serial: activeSerial });
      setScreenshotData(base64Data);
      useLogStore.getState().addLog("success", "Screenshot captured successfully");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Screenshot capture failed: ${msg}`);
    } finally {
      setIsCapturing(false);
    }
  };

  const handleSaveScreenshot = async () => {
    if (!screenshotData) return;
    try {
      const filePath = await save({
        filters: [{ name: "PNG Image", extensions: ["png"] }],
        defaultPath: "wearos_screenshot.png",
      });

      if (filePath) {
        await invoke("save_screenshot_file", {
          filePath,
          base64Data: screenshotData,
        });
        useLogStore.getState().addLog("success", `Screenshot saved to ${filePath}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Save screenshot error: ${msg}`);
    }
  };

  const handleCopyScreenshot = async () => {
    if (!screenshotData) return;
    try {
      const bytes = decodeBase64ToBytes(screenshotData);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "image/png" });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
      useLogStore.getState().addLog("info", "Screenshot copied to clipboard");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Clipboard copy error: ${msg}`);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSerial || !textInput.trim()) return;

    setIsSendingText(true);
    useLogStore.getState().addLog("info", "Injecting text...", "input text");
    try {
      await invoke("inject_text", { serial: activeSerial, text: textInput });
      setTextInput("");
      useLogStore.getState().addLog("success", "Text sent to watch");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to send text: ${msg}`);
    } finally {
      setIsSendingText(false);
    }
  };

  return (
    <div className="view-container">
      <div>
        <h2 className="text-lg font-semibold text-zinc-50 tracking-tight">{t("remote.title")}</h2>
        <p className="text-xs text-zinc-400 mt-0.5">{t("remote.description")}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-4">
          {/* Live Mirroring */}
          <section className="panel p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Tv className="w-4 h-4 text-zinc-400" />
                <span>{t("remote.mirrorCard")}</span>
              </div>
              <p className="text-[11.5px] text-zinc-500 mt-1">{t("remote.mirrorDesc")}</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={handleLaunchMirror}
              disabled={!activeSerial}
              leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
            >
              Mirror
            </Button>
          </section>

          {/* Screenshot Studio */}
          <section className="panel overflow-hidden">
            <div className="panel-header">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <Camera className="w-3.5 h-3.5 text-zinc-500" />
                <span>{t("remote.screenshotCard")}</span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={handleCaptureScreenshot}
                isLoading={isCapturing}
                disabled={!activeSerial}
                leftIcon={<Camera className="w-3.5 h-3.5" />}
              >
                {t("remote.captureBtn")}
              </Button>
            </div>

            <div className="p-5 space-y-4">
              {screenshotData ? (
                <>
                  <div className="flex justify-center p-4 bg-canvas/80 rounded-xl border border-line">
                    <img
                      src={screenshotData}
                      alt="Watch Screenshot"
                      className="max-h-56 rounded-xl border border-line-strong shadow-elevated object-contain"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={handleCopyScreenshot}
                      leftIcon={
                        copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {t("remote.copyClipboard")}
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={handleSaveScreenshot}
                      leftIcon={<Download className="w-3.5 h-3.5" />}
                    >
                      {t("remote.savePng")}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="py-10 text-center text-xs text-zinc-500 bg-canvas/50 rounded-xl border border-dashed border-line">
                  Click &quot;{t("remote.captureBtn")}&quot; to capture the live watch frame.
                </div>
              )}
            </div>
          </section>

          {/* Text Injection */}
          <section className="panel p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <Keyboard className="w-3.5 h-3.5 text-zinc-500" />
              <span>{t("remote.textCard")}</span>
            </div>
            <form onSubmit={handleSendText} className="flex gap-2">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={t("remote.textPlaceholder")}
                className="input-field flex-1"
              />
              <Button
                type="submit"
                size="sm"
                variant="primary"
                isLoading={isSendingText}
                disabled={!activeSerial || !textInput.trim()}
                leftIcon={<Send className="w-3 h-3" />}
              >
                Send
              </Button>
            </form>
          </section>
        </div>

        {/* Right: Hardware Remote */}
        <section className="panel flex flex-col">
          <div className="panel-header">
            <h3 className="text-xs font-semibold text-zinc-200">{t("remote.dpadCard")}</h3>
            <span className="section-kicker">ADB Keyevents</span>
          </div>
          <div className="flex-1 flex items-center justify-center p-6">
            <DpadController />
          </div>
        </section>
      </div>
    </div>
  );
};
