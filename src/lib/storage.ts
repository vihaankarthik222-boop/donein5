import type { ThemeMode, WorkspaceState } from "../types";

const STORAGE_KEY = "donein5_workspace_v1";
const THEME_KEY = "donein5_theme_v1";

function generateClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `d5-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptyWorkspace(): WorkspaceState {
  return {
    activeKits: [],
    activeKitId: null,
    completedTasks: [],
    activeDays: [],
    unlockedBadges: {},
    toneShiftsCount: 0,
    soundEnabled: true,
    soundscapeMode: "off",
    soundscapeVolume: 0.45,
    clientId: generateClientId(),
  };
}

export function loadWorkspace(): WorkspaceState {
  if (typeof window === "undefined") {
    return createEmptyWorkspace();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createEmptyWorkspace();
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    const base = createEmptyWorkspace();
    const soundscapeMode =
      parsed.soundscapeMode === "rain" ||
      parsed.soundscapeMode === "brown" ||
      parsed.soundscapeMode === "off"
        ? parsed.soundscapeMode
        : "off";
    const soundscapeVolume =
      typeof parsed.soundscapeVolume === "number" && Number.isFinite(parsed.soundscapeVolume)
        ? Math.max(0, Math.min(1, parsed.soundscapeVolume))
        : 0.45;
    const safeActiveKits = Array.isArray(parsed.activeKits)
      ? parsed.activeKits.filter(
          (k): k is WorkspaceState["activeKits"][number] =>
            Boolean(k && typeof k === "object" && typeof k.id === "string" && k.drafts && Array.isArray(k.checklist) && Array.isArray(k.call_script)),
        )
      : base.activeKits;
    const safeCompleted = Array.isArray(parsed.completedTasks)
      ? parsed.completedTasks.filter(
          (t): t is WorkspaceState["completedTasks"][number] =>
            Boolean(t && typeof t === "object" && typeof t.id === "string" && typeof t.task_title === "string"),
        )
      : base.completedTasks;
    return {
      activeKits: safeActiveKits,
      activeKitId: typeof parsed.activeKitId === "string" ? parsed.activeKitId : null,
      completedTasks: safeCompleted,
      activeDays: Array.isArray(parsed.activeDays)
        ? parsed.activeDays.filter((d): d is string => typeof d === "string")
        : base.activeDays,
      unlockedBadges:
        parsed.unlockedBadges && typeof parsed.unlockedBadges === "object"
          ? parsed.unlockedBadges
          : base.unlockedBadges,
      toneShiftsCount:
        typeof parsed.toneShiftsCount === "number" && Number.isFinite(parsed.toneShiftsCount)
          ? parsed.toneShiftsCount
          : 0,
      soundEnabled: typeof parsed.soundEnabled === "boolean" ? parsed.soundEnabled : true,
      soundscapeMode,
      soundscapeVolume,
      clientId:
        typeof parsed.clientId === "string" && parsed.clientId.length >= 8
          ? parsed.clientId
          : base.clientId,
    };
  } catch {
    return createEmptyWorkspace();
  }
}

export function saveWorkspace(state: WorkspaceState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function clearWorkspaceStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") {
      return saved;
    }
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // Fallback
  }
  return "light";
}

export function saveTheme(theme: ThemeMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function applyThemeClass(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

const QUOTA_KEY = "donein5_daily_quota_v1";
export const DAILY_KIT_LIMIT = 20;

interface LocalQuotaRecord {
  day: string;
  used: number;
}

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0),
  ).toISOString();
}

export function readClientQuotaUsed(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(QUOTA_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Partial<LocalQuotaRecord>;
    if (parsed.day !== getUtcDayKey()) return 0;
    return typeof parsed.used === "number" && Number.isFinite(parsed.used)
      ? Math.max(0, Math.min(DAILY_KIT_LIMIT, Math.floor(parsed.used)))
      : 0;
  } catch {
    return 0;
  }
}

export function saveClientQuotaUsed(used: number): void {
  if (typeof window === "undefined") return;
  try {
    const record: LocalQuotaRecord = {
      day: getUtcDayKey(),
      used: Math.max(0, Math.min(DAILY_KIT_LIMIT, Math.floor(used))),
    };
    window.localStorage.setItem(QUOTA_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage errors
  }
}

