import { create } from "zustand";
import { generateId } from "@/utils/format";

export interface CommandLog {
  id: string;
  command: string;
  output: string;
  isError: boolean;
  timestamp: string;
}

interface ConsoleStore {
  logs: CommandLog[];
  history: string[];
  addLog: (command: string, output: string, isError: boolean) => void;
  pushHistory: (rawCmd: string) => void;
  clearLogs: () => void;
}

export const useConsoleStore = create<ConsoleStore>((set) => ({
  logs: [
    {
      id: "init",
      command: "adb version",
      output:
        "Android Debug Bridge console ready. Commands target the active watch automatically when applicable (e.g. 'shell getprop', 'devices', 'shell pm list packages').",
      isError: false,
      timestamp: new Date().toLocaleTimeString(),
    },
  ],
  history: [],
  addLog: (command, output, isError) =>
    set((state) => ({
      logs: [
        ...state.logs,
        {
          id: generateId(),
          command,
          output,
          isError,
          timestamp: new Date().toLocaleTimeString(),
        },
      ].slice(-200),
    })),
  pushHistory: (rawCmd) =>
    set((state) => ({
      history: [rawCmd, ...state.history.filter((h) => h !== rawCmd)].slice(0, 100),
    })),
  clearLogs: () => set({ logs: [] }),
}));
