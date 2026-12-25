import React, { useEffect, useState } from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { Badge } from "./Badge";
import { ExternalLink, Shield } from "lucide-react";
import { open as openUrl } from "@tauri-apps/plugin-shell";
import { getVersion } from "@tauri-apps/api/app";
import { useLogStore } from "@/store/useLogStore";

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  const [version, setVersion] = useState("1.2.0");

  useEffect(() => {
    if (!isOpen) return;
    getVersion()
      .then((v) => setVersion(v))
      .catch(() => {});
  }, [isOpen]);

  const handleOpenLink = async (url: string) => {
    try {
      await openUrl(url);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to open link: ${msg}`);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="About WearOS Manager" maxWidth="sm">
      <div className="flex flex-col items-center text-center space-y-4 py-1">
        <div className="w-14 h-14 rounded-full bg-gradient-to-b from-zinc-700/70 to-zinc-900 border border-white/[0.14] flex items-center justify-center shadow-elevated">
          <svg width="28" height="28" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="5.5" stroke="#f4f4f5" strokeWidth="1.2" />
            <path d="M8 5.2V8L10 9.4" stroke="#34d399" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="6" y="0.7" width="4" height="1.6" rx="0.6" fill="#a1a1aa" />
            <rect x="6" y="13.7" width="4" height="1.6" rx="0.6" fill="#a1a1aa" />
          </svg>
        </div>

        <div>
          <h3 className="text-[15px] font-semibold text-zinc-100 tracking-tight">WearOS Manager</h3>
          <p className="text-[11px] text-zinc-500 font-mono mt-0.5 tabular-nums">
            Version {version}
          </p>
        </div>

        <p className="text-xs text-zinc-400 leading-relaxed max-w-xs">
          A desktop suite for managing, sideloading, debloating, and tuning Wear OS smartwatches
          over ADB.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <Badge>Tauri v2</Badge>
          <Badge>Rust</Badge>
          <Badge>React 19</Badge>
          <Badge variant="success">MIT</Badge>
        </div>

        <div className="w-full space-y-2 pt-2">
          <Button
            variant="primary"
            className="w-full"
            onClick={() => handleOpenLink("https://github.com/SriviharReddy/wearos-manager")}
            leftIcon={
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
              </svg>
            }
            rightIcon={<ExternalLink className="w-3 h-3 opacity-60" />}
          >
            GitHub Repository
          </Button>

          <Button
            variant="secondary"
            className="w-full"
            onClick={() =>
              handleOpenLink("https://github.com/SriviharReddy/wearos-manager/releases")
            }
            leftIcon={<Shield className="w-3.5 h-3.5" />}
            rightIcon={<ExternalLink className="w-3 h-3 opacity-60" />}
          >
            Releases &amp; Updates
          </Button>
        </div>

        <div className="pt-1 text-[11px] text-zinc-500 flex items-center gap-1">
          <span>Built by</span>
          <button
            type="button"
            onClick={() => handleOpenLink("https://github.com/SriviharReddy")}
            className="text-zinc-300 hover:text-white font-medium underline underline-offset-2"
          >
            srivihar
          </button>
        </div>
      </div>
    </Modal>
  );
};
