import React, { useState, useEffect, useRef } from "react";
import { useDeviceStore } from "@/store/useDeviceStore";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { Wifi, Radio, Shield, History, Trash2, ArrowRight, Usb } from "lucide-react";

export const ConnectView: React.FC = () => {
  const { t } = useTranslation();
  const {
    connect,
    pair,
    disconnect,
    isConnecting,
    history,
    loadHistory,
    clearHistory,
    deleteHistoryEntry,
    devices,
  } = useDeviceStore();

  const [ip, setIp] = useState<string>("192.168.1.");
  const [port, setPort] = useState<string>("5555");
  const [isPairModalOpen, setIsPairModalOpen] = useState<boolean>(false);
  const [pairIp, setPairIp] = useState<string>("192.168.1.");
  const [pairPort, setPairPort] = useState<string>("");
  const [pairCode, setPairCode] = useState<string>("");
  const [confirmClearOpen, setConfirmClearOpen] = useState<boolean>(false);
  const prefilledRef = useRef(false);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!prefilledRef.current && history.length > 0) {
      prefilledRef.current = true;
      setIp(history[0].ip);
      setPort(String(history[0].port));
      setPairIp(history[0].ip);
    }
  }, [history]);

  const handleConnect = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const portNum = parseInt(port, 10);
    if (!ip.trim() || isNaN(portNum) || portNum < 1 || portNum > 65535) return;
    await connect(ip.trim(), portNum);
  };

  const handlePair = async (e: React.FormEvent) => {
    e.preventDefault();
    const portNum = parseInt(pairPort, 10);
    const cleanCode = pairCode.replace(/\D/g, "");
    if (!pairIp.trim() || isNaN(portNum) || portNum < 1 || portNum > 65535 || cleanCode.length !== 6) {
      return;
    }

    const ok = await pair(pairIp.trim(), portNum, cleanCode);
    if (ok) {
      setIsPairModalOpen(false);
      setPairCode("");
      setIp(pairIp.trim());
    }
  };

  return (
    <div className="view-container">
      <div>
        <h2 className="text-lg font-semibold text-zinc-50 tracking-tight">{t("connect.title")}</h2>
        <p className="text-xs text-zinc-400 mt-0.5">{t("connect.description")}</p>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="panel flex flex-col">
          <div className="panel-header">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <Wifi className="w-3.5 h-3.5 text-zinc-500" />
              <span>Wireless Debugging</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setPairIp(ip);
                setIsPairModalOpen(true);
              }}
              leftIcon={<Shield className="w-3 h-3" />}
            >
              Pair New
            </Button>
          </div>

          <form onSubmit={handleConnect} className="p-5 space-y-4 flex-1 flex flex-col justify-between">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
              <div>
                <label
                  htmlFor="connect-ip"
                  className="section-kicker block mb-1.5"
                >
                  {t("connect.ipAddress")}
                </label>
                <input
                  id="connect-ip"
                  type="text"
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                  placeholder="192.168.1.37"
                  className="input-field font-mono tabular-nums"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="connect-port"
                  className="section-kicker block mb-1.5"
                >
                  {t("connect.port")}
                </label>
                <input
                  id="connect-port"
                  type="number"
                  min={1}
                  max={65535}
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  placeholder="5555"
                  className="input-field font-mono tabular-nums"
                  required
                />
              </div>
            </div>

            <p className="text-[11px] text-zinc-500 leading-relaxed">{t("connect.portHelp")}</p>

            <Button
              type="submit"
              variant="primary"
              isLoading={isConnecting}
              leftIcon={<Radio className="w-3.5 h-3.5" />}
              className="w-full"
            >
              {t("connect.connectBtn")}
            </Button>
          </form>
        </section>

        {/* Active Devices */}
        <section className="panel flex flex-col">
          <div className="panel-header">
            <h3 className="text-xs font-semibold text-zinc-200">{t("connect.status")}</h3>
            <Badge variant={devices.length > 0 ? "success" : "neutral"}>
              {devices.length} attached
            </Badge>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
            {devices.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                <Wifi className="w-6 h-6 text-zinc-700 mb-2" />
                <span className="text-xs text-zinc-500">{t("app.noDevice")}</span>
              </div>
            ) : (
              <div className="divide-y divide-line-subtle -my-1">
                {devices.map((d) => (
                  <div
                    key={d.serial}
                    className="flex items-center justify-between py-3 gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-line flex items-center justify-center text-zinc-400 shrink-0">
                        {d.is_wireless ? (
                          <Wifi className="w-3.5 h-3.5" />
                        ) : (
                          <Usb className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-zinc-100 truncate">
                            {d.model || d.serial}
                          </span>
                          <Badge
                            variant={
                              d.state === "device"
                                ? "success"
                                : d.state === "unauthorized"
                                ? "warning"
                                : "danger"
                            }
                            dot
                          >
                            {d.state}
                          </Badge>
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 mt-0.5 truncate select-text">
                          {d.serial}
                        </div>
                      </div>
                    </div>

                    {d.is_wireless ? (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => disconnect(d.ip || d.serial, d.port)}
                      >
                        {t("connect.disconnectBtn")}
                      </Button>
                    ) : (
                      <Badge>USB</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 3-step micro-guide */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-line-subtle text-[10.5px] text-zinc-500">
              <div>
                <span className="text-zinc-300 font-semibold">1.</span> Enable Developer Options
              </div>
              <div>
                <span className="text-zinc-300 font-semibold">2.</span> Turn on Wireless Debugging
              </div>
              <div>
                <span className="text-zinc-300 font-semibold">3.</span> Pair with 6-digit PIN
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* History */}
      <section className="panel">
        <div className="panel-header">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
            <History className="w-3.5 h-3.5 text-zinc-500" />
            <span>{t("connect.historyTitle")}</span>
            <span className="text-zinc-600 font-mono tabular-nums">({history.length})</span>
          </div>

          {history.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmClearOpen(true)}
              leftIcon={<Trash2 className="w-3 h-3 text-rose-400" />}
            >
              {t("connect.clearHistory")}
            </Button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="text-xs text-zinc-500 py-8 text-center">{t("connect.historyEmpty")}</div>
        ) : (
          <div className="divide-y divide-line-subtle">
            {history.map((item) => (
              <div
                key={`${item.ip}:${item.port}`}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors group"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-line flex items-center justify-center text-zinc-400 shrink-0">
                    <Wifi className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-100 truncate">
                      {item.model || "WearOS Device"}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 mt-0.5 tabular-nums">
                      {item.ip}:{item.port} · {item.date} {item.time}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setIp(item.ip);
                      setPort(String(item.port));
                      connect(item.ip, item.port);
                    }}
                    rightIcon={<ArrowRight className="w-3 h-3" />}
                  >
                    {t("connect.quickConnect")}
                  </Button>
                  <button
                    type="button"
                    onClick={() => deleteHistoryEntry(item.ip, item.port)}
                    className="p-1.5 rounded-lg text-zinc-600 hover:text-rose-400 hover:bg-white/[0.05] transition-colors"
                    title={t("connect.forget")}
                    aria-label={t("connect.forget")}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal
        isOpen={isPairModalOpen}
        onClose={() => setIsPairModalOpen(false)}
        title={t("connect.pairingTitle")}
        description={t("connect.pairingDesc")}
      >
        <form onSubmit={handlePair} className="space-y-4">
          <div>
            <label htmlFor="pair-ip" className="section-kicker block mb-1.5">
              {t("connect.ipAddress")}
            </label>
            <input
              id="pair-ip"
              type="text"
              value={pairIp}
              onChange={(e) => setPairIp(e.target.value)}
              className="input-field font-mono tabular-nums"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pair-port" className="section-kicker block mb-1.5">
                {t("connect.pairPort")}
              </label>
              <input
                id="pair-port"
                type="number"
                min={1}
                max={65535}
                value={pairPort}
                onChange={(e) => setPairPort(e.target.value)}
                placeholder="38367"
                className="input-field font-mono tabular-nums"
                required
              />
            </div>
            <div>
              <label htmlFor="pair-code" className="section-kicker block mb-1.5">
                {t("connect.pairCode")}
              </label>
              <input
                id="pair-code"
                type="text"
                inputMode="numeric"
                value={pairCode}
                onChange={(e) => setPairCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                maxLength={6}
                className="input-field font-mono tracking-[0.25em] tabular-nums"
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="secondary" onClick={() => setIsPairModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isConnecting}>
              {t("connect.submitPair")}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title={t("connect.clearHistory")}
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-300">{t("connect.confirmClearHistory")}</p>
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setConfirmClearOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await clearHistory();
                setConfirmClearOpen(false);
              }}
            >
              {t("connect.clearHistory")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
