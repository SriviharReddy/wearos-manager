import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { PackageInfo, BundledApk, BackupMetadata } from "@/types/adb";
import { useDeviceStore } from "./useDeviceStore";
import { useLogStore } from "./useLogStore";
import { generateId } from "@/utils/format";

export interface SideloadQueueItem {
  id: string;
  name: string;
  filePath: string;
  sizeBytes: number;
  status: "pending" | "installing" | "success" | "error";
  errorMessage?: string;
}

interface AppStore {
  packages: PackageInfo[];
  packagesSerial: string | null;
  bundledApks: BundledApk[];
  backups: BackupMetadata[];
  sideloadQueue: SideloadQueueItem[];
  grantPermissionsOnInstall: boolean;
  activeFilter: string;
  searchTerm: string;
  isLoadingPackages: boolean;
  isLoadingBackups: boolean;
  isPerformingBackup: boolean;
  isInstallingQueue: boolean;

  setFilter: (filter: string) => void;
  setSearchTerm: (term: string) => void;
  setGrantPermissionsOnInstall: (grant: boolean) => void;
  clearPackages: () => void;
  fetchPackages: () => Promise<void>;
  fetchBundledApks: () => Promise<void>;
  fetchBackups: () => Promise<void>;
  addToSideloadQueue: (files: { name: string; path: string; size: number }[]) => void;
  removeFromQueue: (id: string) => void;
  clearQueue: () => void;
  installQueueItem: (id: string) => Promise<boolean>;
  installAllQueue: () => Promise<void>;
  installBundledApk: (apkPath: string) => Promise<boolean>;
  uninstallPackage: (packageName: string, keepData?: boolean) => Promise<boolean>;
  togglePackageEnabled: (packageName: string, currentEnabled: boolean) => Promise<boolean>;
  clearPackageData: (packageName: string) => Promise<boolean>;
  forceStopPackage: (packageName: string) => Promise<boolean>;
  launchPackage: (packageName: string) => Promise<boolean>;
  createBackup: (selectedPackages?: string[]) => Promise<boolean>;
  deleteBackup: (backupFolder: string) => Promise<boolean>;
  restoreBackup: (backupFolder: string, selectedPackages?: string[]) => Promise<boolean>;
}

let packagesRequestId = 0;

export const useAppStore = create<AppStore>((set, get) => ({
  packages: [],
  packagesSerial: null,
  bundledApks: [],
  backups: [],
  sideloadQueue: [],
  grantPermissionsOnInstall: false,
  activeFilter: "user",
  searchTerm: "",
  isLoadingPackages: false,
  isLoadingBackups: false,
  isPerformingBackup: false,
  isInstallingQueue: false,

  setFilter: (filter) => {
    set({ activeFilter: filter });
    get().fetchPackages();
  },

  setSearchTerm: (term) => set({ searchTerm: term }),
  setGrantPermissionsOnInstall: (grant) => set({ grantPermissionsOnInstall: grant }),
  clearPackages: () => set({ packages: [], packagesSerial: null }),

  fetchPackages: async () => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) {
      set({ packages: [], packagesSerial: null, isLoadingPackages: false });
      return;
    }

    const reqId = ++packagesRequestId;
    const filter = get().activeFilter;
    const switchingDevice = get().packagesSerial !== serial;
    set({
      isLoadingPackages: true,
      ...(switchingDevice ? { packages: [], packagesSerial: serial } : {}),
    });

    try {
      const packages = await invoke<PackageInfo[]>("fetch_packages", {
        serial,
        filter,
      });
      if (reqId === packagesRequestId && useDeviceStore.getState().activeSerial === serial) {
        set({ packages, packagesSerial: serial, isLoadingPackages: false });
      }
    } catch (err: unknown) {
      if (reqId === packagesRequestId) {
        const errMsg = err instanceof Error ? err.message : String(err);
        useLogStore.getState().addLog("error", `Failed to load packages: ${errMsg}`);
        set({ isLoadingPackages: false });
      }
    }
  },

  fetchBundledApks: async () => {
    try {
      const bundledApks = await invoke<BundledApk[]>("fetch_bundled_apks");
      set({ bundledApks });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("warn", `Failed to load bundled APKs: ${errMsg}`);
    }
  },

  fetchBackups: async () => {
    set({ isLoadingBackups: true });
    try {
      const backups = await invoke<BackupMetadata[]>("fetch_backups", {});
      set({ backups, isLoadingBackups: false });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to load backups: ${errMsg}`);
      set({ isLoadingBackups: false });
    }
  },

  addToSideloadQueue: (files) => {
    const newItems: SideloadQueueItem[] = files.map((f) => ({
      id: generateId(),
      name: f.name,
      filePath: f.path,
      sizeBytes: f.size,
      status: "pending",
    }));

    set((state) => ({
      sideloadQueue: [...state.sideloadQueue, ...newItems],
    }));
  },

  removeFromQueue: (id) =>
    set((state) => ({
      sideloadQueue: state.sideloadQueue.filter((item) => item.id !== id),
    })),

  clearQueue: () => set({ sideloadQueue: [] }),

  installQueueItem: async (id) => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) return false;

    const item = get().sideloadQueue.find((i) => i.id === id);
    if (!item || item.status === "installing") return false;

    const grantPermissions = get().grantPermissionsOnInstall;

    set((state) => ({
      sideloadQueue: state.sideloadQueue.map((i) =>
        i.id === id ? { ...i, status: "installing", errorMessage: undefined } : i
      ),
    }));

    useLogStore
      .getState()
      .addLog(
        "info",
        `Installing APK: ${item.name}...`,
        `adb install -r${grantPermissions ? " -g" : ""} "${item.filePath}"`
      );

    try {
      await invoke("sideload_apk", {
        serial,
        apkPath: item.filePath,
        grantPermissions,
      });
      useLogStore.getState().addLog("success", `Successfully installed ${item.name}`);

      set((state) => ({
        sideloadQueue: state.sideloadQueue.map((i) =>
          i.id === id ? { ...i, status: "success" } : i
        ),
      }));
      get().fetchPackages();
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to install ${item.name}: ${errMsg}`);

      set((state) => ({
        sideloadQueue: state.sideloadQueue.map((i) =>
          i.id === id ? { ...i, status: "error", errorMessage: errMsg } : i
        ),
      }));
      return false;
    }
  },

  installAllQueue: async () => {
    if (get().isInstallingQueue) return;
    set({ isInstallingQueue: true });
    try {
      const queue = get().sideloadQueue.filter(
        (i) => i.status === "pending" || i.status === "error"
      );
      for (const item of queue) {
        await get().installQueueItem(item.id);
      }
    } finally {
      set({ isInstallingQueue: false });
    }
  },

  installBundledApk: async (apkPath) => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) return false;
    const grantPermissions = get().grantPermissionsOnInstall;

    useLogStore.getState().addLog("info", `Installing companion APK: ${apkPath}...`, "adb install");
    try {
      await invoke("sideload_apk", { serial, apkPath, grantPermissions });
      useLogStore.getState().addLog("success", `Installed companion APK: ${apkPath}`);
      get().fetchPackages();
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Installation failed: ${errMsg}`);
      return false;
    }
  },

  uninstallPackage: async (packageName, keepData = false) => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) return false;

    useLogStore
      .getState()
      .addLog(
        "info",
        `Uninstalling package ${packageName}...`,
        `pm uninstall ${keepData ? "-k " : ""}--user 0 ${packageName}`
      );

    try {
      await invoke("uninstall_app", {
        serial,
        packageName,
        keepData,
      });
      useLogStore.getState().addLog("success", `Uninstalled ${packageName}`);
      get().fetchPackages();
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to uninstall ${packageName}: ${errMsg}`);
      return false;
    }
  },

  togglePackageEnabled: async (packageName, currentEnabled) => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) return false;

    try {
      if (currentEnabled) {
        await invoke("disable_app", { serial, packageName });
        useLogStore.getState().addLog("info", `Disabled package ${packageName}`);
      } else {
        await invoke("enable_app", { serial, packageName });
        useLogStore.getState().addLog("info", `Enabled package ${packageName}`);
      }
      get().fetchPackages();
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Toggle state failed for ${packageName}: ${errMsg}`);
      return false;
    }
  },

  clearPackageData: async (packageName) => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) return false;

    try {
      await invoke("clear_app_data", { serial, packageName });
      useLogStore.getState().addLog("success", `Cleared data and cache for ${packageName}`);
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Clear data failed: ${errMsg}`);
      return false;
    }
  },

  forceStopPackage: async (packageName) => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) return false;

    try {
      await invoke("force_stop_app", { serial, packageName });
      useLogStore.getState().addLog("info", `Force stopped ${packageName}`);
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Force stop failed for ${packageName}: ${errMsg}`);
      return false;
    }
  },

  launchPackage: async (packageName) => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) return false;

    try {
      await invoke("launch_app", { serial, packageName });
      useLogStore.getState().addLog("info", `Launched ${packageName} on watch screen`);
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to launch ${packageName}: ${errMsg}`);
      return false;
    }
  },

  createBackup: async (selectedPackages) => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) return false;

    set({ isPerformingBackup: true });
    useLogStore.getState().addLog("info", "Starting APK backup extraction...", "adb pull");

    try {
      const metadata = await invoke<BackupMetadata>("create_backup", {
        serial,
        targetPackages: selectedPackages ?? null,
        outputDir: null,
      });
      useLogStore
        .getState()
        .addLog(
          "success",
          `Backup completed! ${metadata.app_count} apps saved to ${metadata.folder_name}`
        );
      set({ isPerformingBackup: false });
      get().fetchBackups();
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Backup failed: ${errMsg}`);
      set({ isPerformingBackup: false });
      return false;
    }
  },

  deleteBackup: async (backupFolder) => {
    try {
      await invoke("delete_backup_snapshot", { backupFolder });
      useLogStore.getState().addLog("info", `Deleted backup snapshot: ${backupFolder}`);
      await get().fetchBackups();
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Failed to delete backup: ${errMsg}`);
      return false;
    }
  },

  restoreBackup: async (backupFolder, selectedPackages) => {
    const serial = useDeviceStore.getState().activeSerial;
    if (!serial) return false;

    useLogStore.getState().addLog("info", `Restoring apps from ${backupFolder}...`, "adb install");

    try {
      const restored = await invoke<string[]>("restore_backup_snapshot", {
        serial,
        backupFolder,
        selectedPackages: selectedPackages ?? null,
      });
      useLogStore
        .getState()
        .addLog("success", `Restoration complete: ${restored.length} apps installed.`);
      get().fetchPackages();
      return true;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      useLogStore.getState().addLog("error", `Restore failed: ${errMsg}`);
      return false;
    }
  },
}));
