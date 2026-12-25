import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { AdbDevice, DeviceInfo, DeviceHistoryRecord, ViewType } from "@/types/adb";
import { useLogStore } from "./useLogStore";

interface DeviceStore {
  devices: AdbDevice[];
  activeSerial: string | null;
  deviceInfo: DeviceInfo | null;
  deviceInfoError: string | null;
  isLoadingInfo: boolean;
  isRefreshing: boolean;
  history: DeviceHistoryRecord[];
  currentView: ViewType;
  isConnecting: boolean;

  setCurrentView: (view: ViewType) => void;
  setActiveSerial: (serial: string | null) => void;
  refreshDevices: () => Promise<void>;
  refreshDeviceInfo: () => Promise<void>;
  connect: (ip: string, port: number) => Promise<boolean>;
  disconnect: (ip: string, port?: number) => Promise<void>;
  pair: (ip: string, port: number, code: string) => Promise<boolean>;
  loadHistory: () => Promise<void>;
  clearHistory: () => Promise<void>;
  deleteHistoryEntry: (ip: string, port: number) => Promise<void>;
  restartAdb: () => Promise<void>;
}

let refreshInFlight = false;
let infoRequestId = 0;

function formatTargetSerial(ip: string, port: number): string {
  const trimmed = ip.trim();
  return trimmed.includes(":") && !trimmed.startsWith("[")
    ? `[${trimmed}]:${port}`
    : `${trimmed}:${port}`;
}

export const useDeviceStore = create<DeviceStore>((set, get) => ({
  devices: [],
  activeSerial: null,
  deviceInfo: null,
  deviceInfoError: null,
  isLoadingInfo: false,
  isRefreshing: false,
  history: [],
  currentView: "dashboard",
  isConnecting: false,

  setCurrentView: (view) => set({ currentView: view }),

  setActiveSerial: (serial) => {
    const prev = get().activeSerial;
    if (prev !== serial) {
      set({ activeSerial: serial, deviceInfo: null, deviceInfoError: null });
    }
    if (serial) {
      const target = get().devices.find((d) => d.serial === serial);
      if (target && target.state === "device") {
        get().refreshDeviceInfo();
      }
    }
  },

  refreshDevices: async () => {
    if (refreshInFlight) return;
    refreshInFlight = true;
    set({ isRefreshing: true });

    try {
      const devices = await invoke<AdbDevice[]>("list_devices");
      const current = get().activeSerial;
      const currentDevice = devices.find((d) => d.serial === current);

      set({ devices });

      if (devices.length === 0) {
        if (current !== null || get().deviceInfo !== null) {
          set({ activeSerial: null, deviceInfo: null, deviceInfoError: null });
        }
      } else if (!currentDevice) {
        const ready = devices.find((d) => d.state === "device") ?? devices[0];
        get().setActiveSerial(ready.serial);
      } else if (currentDevice.state === "device" && !get().deviceInfo && !get().isLoadingInfo) {
        get().refreshDeviceInfo();
      } else if (currentDevice.state !== "device" && get().deviceInfo) {
        set({ deviceInfo: null });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to list devices: ${errMsg}`);
    } finally {
      refreshInFlight = false;
      set({ isRefreshing: false });
    }
  },

  refreshDeviceInfo: async () => {
    const serial = get().activeSerial;
    if (!serial) return;

    const target = get().devices.find((d) => d.serial === serial);
    if (target && target.state !== "device") {
      set({ deviceInfo: null, isLoadingInfo: false });
      return;
    }

    const reqId = ++infoRequestId;
    set({ isLoadingInfo: true, deviceInfoError: null });
    try {
      const info = await invoke<DeviceInfo>("fetch_device_info", { serial });
      if (reqId === infoRequestId && get().activeSerial === serial) {
        set({ deviceInfo: info, isLoadingInfo: false, deviceInfoError: null });
      }
    } catch (err: unknown) {
      if (reqId === infoRequestId && get().activeSerial === serial) {
        const errMsg = err instanceof Error ? err.message : String(err);
        set({ isLoadingInfo: false, deviceInfoError: errMsg });
        useLogStore.getState().addLog("warn", `Could not fetch device info: ${errMsg}`);
      }
    }
  },

  connect: async (ip: string, port: number) => {
    set({ isConnecting: true });
    useLogStore.getState().addLog("info", `Connecting to ${ip}:${port}...`, "adb connect");
    try {
      const res = await invoke<string>("connect_device", { ip, port });
      useLogStore.getState().addLog("success", res);
      await get().refreshDevices();
      const targetSerial = formatTargetSerial(ip, port);
      const match = get().devices.find((d) => d.serial === targetSerial);
      if (match) {
        get().setActiveSerial(match.serial);
      }
      await get().loadHistory();
      set({ isConnecting: false });
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Connection failed: ${errMsg}`);
      set({ isConnecting: false });
      return false;
    }
  },

  disconnect: async (ip: string, port?: number) => {
    useLogStore.getState().addLog("info", `Disconnecting from ${ip}...`, "adb disconnect");
    try {
      const res = await invoke<string>("disconnect_device", { ip, port });
      useLogStore.getState().addLog("info", res);
      await get().refreshDevices();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Disconnect error: ${errMsg}`);
    }
  },

  pair: async (ip: string, port: number, code: string) => {
    set({ isConnecting: true });
    useLogStore.getState().addLog("info", `Pairing with ${ip}:${port}...`, "adb pair");
    try {
      const res = await invoke<string>("pair_device", { ip, port, code });
      useLogStore.getState().addLog("success", res);
      set({ isConnecting: false });
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Pairing failed: ${errMsg}`);
      set({ isConnecting: false });
      return false;
    }
  },

  loadHistory: async () => {
    try {
      const history = await invoke<DeviceHistoryRecord[]>("fetch_history");
      set({ history });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("warn", `Failed to load history: ${errMsg}`);
    }
  },

  clearHistory: async () => {
    try {
      await invoke("clear_device_history");
      set({ history: [] });
      useLogStore.getState().addLog("info", "Connection history cleared.");
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to clear history: ${errMsg}`);
    }
  },

  deleteHistoryEntry: async (ip: string, port: number) => {
    try {
      await invoke("delete_history_record", { ip, port });
      set((state) => ({
        history: state.history.filter((h) => !(h.ip === ip && h.port === port)),
      }));
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to delete history entry: ${errMsg}`);
    }
  },

  restartAdb: async () => {
    useLogStore
      .getState()
      .addLog("info", "Restarting ADB daemon...", "adb kill-server && adb start-server");
    try {
      await invoke("restart_adb");
      useLogStore.getState().addLog("success", "ADB daemon restarted.");
      await get().refreshDevices();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to restart ADB: ${errMsg}`);
    }
  },
}));
