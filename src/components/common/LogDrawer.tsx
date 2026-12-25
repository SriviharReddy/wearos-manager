import React, { useState, useRef, useEffect } from "react";
import { useLogStore } from "@/store/useLogStore";
import { Terminal, Trash2, X, Copy, Check } from "lucide-react";
import { clsx } from "clsx";

export const LogDrawer: React.FC = () => {
  const { logs, isOpen, setOpen, clearLogs } = useLogStore();
  const [filter, setFilter] = useState<string>("all");
  const [copied, setCopied] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, isOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const filteredLogs = logs.filter((log) => (filter === "all" ? true : log.level === filter));

  const handleCopyLogs = async () => {
    try {
      const text = filteredLogs
        .map(
          (l) =>
            `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.command ? `(${l.command}) ` : ""}${l.message}`
        )
        .join("\n");
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy logs:", err);
    }
  };

  const levelTone = {
    info: "text-sky-300 bg-sky-500/[0.1] border-sky-500/[0.2]",
    success: "text-emerald-300 bg-emerald-500/[0.1] border-emerald-500/[0.2]",
    warn: "text-amber-300 bg-amber-500/[0.1] border-amber-500/[0.2]",
    error: "text-rose-300 bg-rose-500/[0.1] border-rose-500/[0.2]",
  };

  return (
    <div className="h-56 bg-[#0b0b0e] border-t border-line shadow-[0_-12px_32px_rgba(0,0,0,0.45)] flex flex-col shrink-0 z-20">
      <div className="flex items-center justify-between px-5 h-10 bg-surface border-b border-line-subtle select-none">
        <div className="flex items-center gap-2 text-xs font-mono text-zinc-300">
          <Terminal className="w-3.5 h-3.5 text-zinc-500" />
          <span className="font-medium text-zinc-200">Activity Log</span>
          <span className="text-zinc-500 tabular-nums">({filteredLogs.length})</span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="segmented-bar">
            {["all", "info", "success", "warn", "error"].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={clsx(
                  "px-2 py-0.5 rounded-[8px] text-[10px] font-medium capitalize transition-all",
                  filter === f
                    ? "bg-surface-hover text-zinc-100 shadow-control"
                    : "text-zinc-500 hover:text-zinc-300"
                )}
              >
                {f}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopyLogs}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
            title="Copy visible logs"
            aria-label="Copy visible logs"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={clearLogs}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-white/[0.06] transition-colors"
            title="Clear logs"
            aria-label="Clear logs"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors"
            title="Close console"
            aria-label="Close console"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-2.5 font-mono text-[11.5px] space-y-1 select-text">
        {filteredLogs.length === 0 ? (
          <div className="text-zinc-600 italic py-6 text-center">No log entries match filter.</div>
        ) : (
          filteredLogs.map((log) => (
            <div
              key={log.id}
              className="flex items-start gap-2.5 py-0.5 leading-relaxed hover:bg-white/[0.02] rounded px-1 -mx-1"
            >
              <span className="text-zinc-600 shrink-0 select-none text-[10.5px] tabular-nums pt-[1px]">
                {log.timestamp}
              </span>
              <span
                className={clsx(
                  "px-1.5 py-[1px] rounded text-[9.5px] uppercase font-semibold border shrink-0 w-[54px] text-center",
                  levelTone[log.level]
                )}
              >
                {log.level}
              </span>
              {log.command && (
                <span className="text-zinc-500 shrink-0">[{log.command}]</span>
              )}
              <span className="text-zinc-300 break-all">{log.message}</span>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
};
