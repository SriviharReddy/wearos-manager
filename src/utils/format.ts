export function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return idx === 0 ? `${bytes} B` : `${value.toFixed(value >= 10 ? 1 : 2)} ${units[idx]}`;
}

export function decodeBase64ToBytes(dataUrlOrBase64: string): Uint8Array {
  const base64 = dataUrlOrBase64.replace(/^data:[^;]+;base64,/, "");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Quote-aware CLI argument splitter supporting single quotes, double quotes, and backslash escapes.
 */
export function parseCommandArgs(input: string): string[] {
  const args: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  let hasToken = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (escaped) {
      current += ch;
      escaped = false;
      hasToken = true;
      continue;
    }

    if (ch === "\\" && !inSingle) {
      escaped = true;
      hasToken = true;
      continue;
    }

    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      hasToken = true;
      continue;
    }

    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      hasToken = true;
      continue;
    }

    if (/\s/.test(ch) && !inSingle && !inDouble) {
      if (hasToken) {
        args.push(current);
        current = "";
        hasToken = false;
      }
      continue;
    }

    current += ch;
    hasToken = true;
  }

  if (hasToken) {
    args.push(current);
  }

  return args;
}

const CRITICAL_PACKAGE_PREFIXES = [
  "android",
  "com.android.systemui",
  "com.android.settings",
  "com.android.shell",
  "com.android.providers.",
  "com.google.android.gms",
  "com.google.android.wearable.app",
  "com.google.android.wearable.sysui",
  "com.samsung.android.wearable.sysui",
  "com.samsung.android.watch.watchface",
];

export function isCriticalPackage(pkg: string): boolean {
  return CRITICAL_PACKAGE_PREFIXES.some(
    (prefix) => pkg === prefix || (prefix.endsWith(".") && pkg.startsWith(prefix))
  );
}
