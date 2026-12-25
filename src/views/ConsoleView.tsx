import React, { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useConsoleStore } from "@/store/useConsoleStore";
import { useLogStore } from "@/store/useLogStore";
import { parseCommandArgs } from "@/utils/format";
import { invoke } from "@tauri-apps/api/core";
import { Terminal, Send, Trash2, Copy, Check } from "lucide-react";

const GLOBAL_ADB_SUBCOMMANDS = new Set([
  "devices",
  "connect",
  "disconnect",
  "pair",
  "version",
  "help",
  "start-server",
  "kill-server",
  "reconnect",
  "keygen",
]);

export const ConsoleView: React.FC = () => {
  const { t } = useTranslation();
  const activeSerial = useDeviceStore((s) => s.activeSerial);
  const { logs, history, addLog, pushHistory, clearLogs } = useConsoleStore();

  const [input, setInput] = useState("");
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [isRunning, setIsRunning] = useState(false);
  const [copied, setCopied] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleExecute = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawCmd = input.trim();
    if (!rawCmd || isRunning) return;

    const stripped = rawCmd.startsWith("adb ")
      ? rawCmd.substring(4).trim()
      : rawCmd === "adb"
      ? ""
      : rawCmd;
    let args = parseCommandArgs(stripped);
    if (args.length === 0) return;

    const hasSerialFlag = args.includes("-s") || args.includes("-d") || args.includes("-e");
    if (activeSerial && !hasSerialFlag && !GLOBAL_ADB_SUBCOMMANDS.has(args[0])) {
      args = ["-s", activeSerial, ...args];
    }

    setIsRunning(true);
    setInput("");
    pushHistory(rawCmd);
    setHistoryIndex(-1);

    const displayCmd = `adb ${args.join(" ")}`;
    try {
      const output = await invoke<string>("execute_raw_adb", { args });
      addLog(displayCmd, output || "(No output returned)", false);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      addLog(displayCmd, errMsg, true);
    } finally {
      setIsRunning(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (history.length > 0 && historyIndex < history.length - 1) {
        const nextIdx = historyIndex + 1;
        setHistoryIndex(nextIdx);
        setInput(history[nextIdx]);
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIndex > 0) {
        const nextIdx = historyIndex - 1;
        setHistoryIndex(nextIdx);
        setInput(history[nextIdx]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setInput("");
      }
    }
  };

  const handleCopyLogs = async () => {
    try {
      const text = logs.map((l) => `> ${l.command}\n${l.output}\n`).join("\n");
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Clipboard copy failed: ${msg}`);
    }
  };

  return (
    <div className="view-container-fixed">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-lg font-semibold text-zinc-50 tracking-tight">
            {t("console.title")}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">{t("console.description")}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={handleCopyLogs}
            leftIcon={
              copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )
            }
          >
            Copy
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={clearLogs}
            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
          >
            {t("console.clearBtn")}
          </Button>
        </div>
      </div>

      {/* Unified Terminal Surface */}
      <section className="panel flex-1 min-h-0 flex flex-col overflow-hidden bg-[#08080a]">
        <div className="px-4 py-2 border-b border-line-subtle bg-surface flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
            <Terminal className="w-3.5 h-3.5 text-zinc-500" />
            <span>adb session</span>
          </div>
          {activeSerial ? (
            <Badge variant="success" dot>
              <span className="font-mono">{activeSerial}</span>
            </Badge>
          ) : (
            <Badge>global</Badge>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 font-mono text-xs space-y-4 select-text">
          {logs.map((log) => (
            <div key={log.id} className="space-y-1.5">
              <div className="flex items-center gap-2 font-medium">
                <span className="text-zinc-600 text-[10.5px] select-none tabular-nums">
                  {log.timestamp}
                </span>
                <span className="text-emerald-400 select-none">$</span>
                <span className="text-zinc-100">{log.command}</span>
              </div>
              <pre
                className={`pl-4 py-1.5 whitespace-pre-wrap break-words leading-relaxed border-l-2 ${
                  log.isError
                    ? "border-rose-500/60 text-rose-300 bg-rose-500/[0.04]"
                    : "border-white/[0.08] text-zinc-300"
                }`}
              >
                {log.output}
              </pre>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={handleExecute}
          className="p-3 border-t border-line-subtle bg-surface/60 flex items-center gap-2 shrink-0"
        >
          <div className="relative flex-1">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-emerald-400 font-mono text-xs select-none pointer-events-none">
              $ <span className="text-zinc-500">adb</span>
            </span>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t("console.inputPlaceholder")}
              className="input-field pl-[62px] py-2 font-mono bg-canvas"
              autoFocus
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            isLoading={isRunning}
            leftIcon={<Send className="w-3.5 h-3.5" />}
          >
            {t("console.runBtn")}
          </Button>
        </form>
      </section>
    </div>
  );
};
