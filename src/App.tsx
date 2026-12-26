import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, CloudOff, Receipt, Undo2, X } from "lucide-react";
import type {
  AchievementBadge,
  AppView,
  AuthUserProfile,
  CompletedTask,
  DraftTone,
  ExecutionKit,
  ObjectionHandler,
  QuotaInfo,
  SoundscapeMode,
  SyncStatus,
  TaskCategory,
  ThemeMode,
  WorkspaceState,
} from "./types";
import {
  clearWorkspaceStorage,
  createEmptyWorkspace,
  DAILY_KIT_LIMIT,
  getNextUtcMidnightIso,
  loadTheme,
  loadWorkspace,
  readClientQuotaUsed,
  saveClientQuotaUsed,
  saveTheme,
  saveWorkspace,
  applyThemeClass,
} from "./lib/storage";
import {
  computeBadgeStats,
  computeBrainClutter,
  evaluateNewBadges,
  getKitMinutes,
  getLocalDayKey,
  getTaskMinutesSaved,
} from "./lib/badges";
import { BadgeIcon } from "./lib/badgeIcons";
import { playDoneChime } from "./lib/sound";
import { soundscapeEngine } from "./lib/soundscapes";
import { Header } from "./components/Header";
import { BrainClutterMeter } from "./components/BrainClutterMeter";
import { BrainDumpInput } from "./components/BrainDumpInput";
import { ExecutionKitCard } from "./components/ExecutionKitCard";
import { SidebarMomentum } from "./components/SidebarMomentum";
import { QueueView } from "./components/QueueView";
import { WinsRewardsView } from "./components/WinsRewardsView";
import { HowItWorksView } from "./components/HowItWorksView";
import { SettingsModal } from "./components/SettingsModal";
import { DecisionRouletteModal } from "./components/DecisionRouletteModal";
import { ReceiptOfReliefModal } from "./components/ReceiptOfReliefModal";
import { AccountModal } from "./components/AccountModal";
import {
  formatAuthError,
  isFirebaseConfigured,
  loadCloudWorkspace,
  mergeWorkspaces,
  saveCloudWorkspace,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
} from "./lib/firebase";

interface GeneratedKitResponse {
  kit: {
    task_title: string;
    category: TaskCategory;
    micro_step: string;
    subject_line: string;
    est_minutes_saved?: number;
    drafts: { polite: string; direct: string; firm: string };
    call_script: string[];
    checklist: string[];
    objections?: ObjectionHandler[];
  };
  quota?: QuotaInfo;
}

interface CompletionToast {
  kit: ExecutionKit;
  completedId: string;
  taskTitle: string;
  unlockedBadges: AchievementBadge[];
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspace());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [view, setView] = useState<AppView>("workspace");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rouletteOpen, setRouletteOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [autoStartTimerNonce, setAutoStartTimerNonce] = useState(0);

  const [brainDump, setBrainDump] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);

  const [isShrinking, setIsShrinking] = useState(false);
  const [shrinkError, setShrinkError] = useState<string | null>(null);
  const [isLoadingObjections, setIsLoadingObjections] = useState(false);
  const [objectionsError, setObjectionsError] = useState<string | null>(null);

  const [toast, setToast] = useState<CompletionToast | null>(null);
  const [badgeBanner, setBadgeBanner] = useState<AchievementBadge | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const badgeTimerRef = useRef<number | null>(null);
  const audioUnlockedRef = useRef(false);

  // Optional Google Sign-In & Cloud Firestore Sync state
  const [accountOpen, setAccountOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("local");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const workspaceRef = useRef<WorkspaceState>(workspace);
  const cloudReadyUidRef = useRef<string | null>(null);
  const lastSyncedSignatureRef = useRef<string>("");
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  const buildSyncSignature = useCallback((ws: WorkspaceState): string => {
    return JSON.stringify({
      activeKits: ws.activeKits.map((k) => ({
        id: k.id,
        original_task: k.original_task,
        task_title: k.task_title,
        category: k.category,
        micro_step: k.micro_step,
        step_history: k.step_history,
        subject_line: k.subject_line,
        est_minutes_saved: k.est_minutes_saved,
        drafts: k.drafts,
        selected_tone: k.selected_tone,
        call_script: k.call_script,
        checklist: k.checklist,
        objections: k.objections,
        created_at: k.created_at,
        pinned: k.pinned,
        timer_completed: k.timer_completed,
      })),
      activeKitId: ws.activeKitId,
      completedTasks: ws.completedTasks,
      activeDays: ws.activeDays,
      unlockedBadges: ws.unlockedBadges,
      toneShiftsCount: ws.toneShiftsCount,
      soundEnabled: ws.soundEnabled,
      soundscapeMode: ws.soundscapeMode,
      soundscapeVolume: ws.soundscapeVolume,
    });
  }, []);

  const syncSignature = useMemo(
    () => buildSyncSignature(workspace),
    [buildSyncSignature, workspace],
  );

  // Subscribe to Firebase Auth changes (no-op if env vars aren't configured)
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let active = true;
    const unsubscribe = subscribeToAuth(async (user) => {
      if (!active) return;
      if (!user) {
        cloudReadyUidRef.current = null;
        lastSyncedSignatureRef.current = "";
        setAuthUser(null);
        setSyncStatus("local");
        setLastSyncedAt(null);
        return;
      }

      setAuthUser(user);
      if (cloudReadyUidRef.current === user.uid) return;

      setSyncStatus("syncing");
      setAuthError(null);
      try {
        const cloudData = await loadCloudWorkspace(user.uid);
        if (!active) return;
        const merged = mergeWorkspaces(workspaceRef.current, cloudData);
        const mergedSig = buildSyncSignature(merged);
        lastSyncedSignatureRef.current = mergedSig;
        workspaceRef.current = merged;
        setWorkspace(merged);
        const syncedAt = await saveCloudWorkspace(user.uid, merged);
        if (!active) return;
        cloudReadyUidRef.current = user.uid;
        setLastSyncedAt(syncedAt);
        setSyncStatus("synced");
      } catch (err) {
        if (!active) return;
        setSyncStatus("error");
        setAuthError(formatAuthError(err));
      }
    });
    return () => {
      active = false;
      unsubscribe();
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [buildSyncSignature]);

  // Debounced cloud sync on meaningful workspace updates (skips timer ticks)
  useEffect(() => {
    if (!authUser || cloudReadyUidRef.current !== authUser.uid) return;
    if (syncSignature === lastSyncedSignatureRef.current) return;

    setSyncStatus("syncing");
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(async () => {
      const targetUid = authUser.uid;
      const snapshot = workspaceRef.current;
      const snapshotSig = buildSyncSignature(snapshot);
      try {
        const syncedAt = await saveCloudWorkspace(targetUid, snapshot);
        if (cloudReadyUidRef.current === targetUid) {
          lastSyncedSignatureRef.current = snapshotSig;
          setLastSyncedAt(syncedAt);
          setSyncStatus("synced");
        }
      } catch (err) {
        if (cloudReadyUidRef.current === targetUid) {
          setSyncStatus("error");
          setAuthError(formatAuthError(err));
        }
      }
    }, 1200);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [authUser, buildSyncSignature, syncSignature]);

  const handleSignInGoogle = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      await signOutUser();
      cloudReadyUidRef.current = null;
      lastSyncedSignatureRef.current = "";
      setSyncStatus("local");
      setLastSyncedAt(null);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncNow = async () => {
    if (!authUser || syncStatus === "syncing") return;
    setSyncStatus("syncing");
    setAuthError(null);
    try {
      const cloudData = await loadCloudWorkspace(authUser.uid);
      const merged = mergeWorkspaces(workspaceRef.current, cloudData);
      const mergedSig = buildSyncSignature(merged);
      lastSyncedSignatureRef.current = mergedSig;
      workspaceRef.current = merged;
      setWorkspace(merged);
      const syncedAt = await saveCloudWorkspace(authUser.uid, merged);
      setLastSyncedAt(syncedAt);
      setSyncStatus("synced");
    } catch (err) {
      setSyncStatus("error");
      setAuthError(formatAuthError(err));
    }
  };

  // Sync Tailwind .dark class and persist theme preference
  useEffect(() => {
    applyThemeClass(theme);
    saveTheme(theme);
  }, [theme]);

  // Persist workspace to localStorage
  useEffect(() => {
    saveWorkspace(workspace);
  }, [workspace]);

  // Sync ambient Web Audio volume whenever changed
  useEffect(() => {
    soundscapeEngine.setVolume(workspace.soundscapeVolume);
  }, [workspace.soundscapeVolume]);

  // Stop ambient soundscape cleanly on unmount
  useEffect(() => {
    return () => {
      soundscapeEngine.stop();
    };
  }, []);

  // Fetch server daily quota on load and reconcile with localStorage counter
  useEffect(() => {
    let cancelled = false;
    const localUsed = readClientQuotaUsed();
    fetch("/api/quota", {
      headers: { "x-client-id": workspace.clientId },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: QuotaInfo | null) => {
        if (!cancelled && data && typeof data.remaining === "number") {
          const reconciledUsed = Math.max(data.used, localUsed);
          saveClientQuotaUsed(reconciledUsed);
          setQuota({
            ...data,
            used: reconciledUsed,
            remaining: Math.max(0, data.limit - reconciledUsed),
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQuota({
            limit: DAILY_KIT_LIMIT,
            used: localUsed,
            remaining: Math.max(0, DAILY_KIT_LIMIT - localUsed),
            resetAt: getNextUtcMidnightIso(),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [workspace.clientId]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (badgeTimerRef.current) window.clearTimeout(badgeTimerRef.current);
    };
  }, []);

  const stats = useMemo(
    () =>
      computeBadgeStats(
        workspace.completedTasks,
        workspace.activeDays,
        workspace.toneShiftsCount,
      ),
    [workspace.completedTasks, workspace.activeDays, workspace.toneShiftsCount],
  );

  const clutter = useMemo(
    () => computeBrainClutter(workspace.activeKits),
    [workspace.activeKits],
  );

  const activeKit = useMemo(() => {
    if (!workspace.activeKits.length) return null;
    if (workspace.activeKitId) {
      const found = workspace.activeKits.find((k) => k.id === workspace.activeKitId);
      if (found) return found;
    }
    return workspace.activeKits[0];
  }, [workspace.activeKits, workspace.activeKitId]);

  const showBadgeToast = (badge: AchievementBadge) => {
    setBadgeBanner(badge);
    if (badgeTimerRef.current) window.clearTimeout(badgeTimerRef.current);
    badgeTimerRef.current = window.setTimeout(() => setBadgeBanner(null), 5500);
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleSetSoundscape = (mode: SoundscapeMode) => {
    audioUnlockedRef.current = true;
    setWorkspace((prev) => ({ ...prev, soundscapeMode: mode }));
    if (mode === "off") {
      soundscapeEngine.stop();
    } else {
      soundscapeEngine.start(mode, workspace.soundscapeVolume);
    }
  };

  const handleSetSoundscapeVolume = (volume: number) => {
    const clamped = Math.max(0.05, Math.min(1, volume));
    setWorkspace((prev) => ({ ...prev, soundscapeVolume: clamped }));
    if (workspace.soundscapeMode !== "off" && audioUnlockedRef.current) {
      soundscapeEngine.setVolume(clamped);
    }
  };

  const handleNewTask = () => {
    setView("workspace");
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const handleGenerateKit = async (taskText: string) => {
    const cleaned = taskText.trim();
    if (!cleaned || isGenerating) return;

    // Client-side free-tier quota guard before making any API call
    const localUsed = readClientQuotaUsed();
    if (localUsed >= DAILY_KIT_LIMIT) {
      setQuota({
        limit: DAILY_KIT_LIMIT,
        used: DAILY_KIT_LIMIT,
        remaining: 0,
        resetAt: quota?.resetAt || getNextUtcMidnightIso(),
      });
      return;
    }

    setIsGenerating(true);
    setGenerateError(null);
    setShrinkError(null);
    setObjectionsError(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);

    try {
      const response = await fetch("/api/generate-kit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": workspace.clientId,
        },
        body: JSON.stringify({ task: cleaned }),
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => null)) as
        | (GeneratedKitResponse & { error?: string })
        | null;

      if (payload?.quota) {
        const reconciledUsed = Math.max(payload.quota.used, readClientQuotaUsed());
        saveClientQuotaUsed(reconciledUsed);
        setQuota({
          ...payload.quota,
          used: reconciledUsed,
          remaining: Math.max(0, payload.quota.limit - reconciledUsed),
          resetAt: payload.quota.resetAt || getNextUtcMidnightIso(),
        });
      }

      if (!response.ok || !payload?.kit) {
        if (response.status === 404 && !payload) {
          setGenerateError(
            "The AI backend (/api/generate-kit) isn't live on this host yet. Redeploy the latest code with GEMINI_API_KEY set in your hosting environment variables.",
          );
          return;
        }
        if (response.status === 504) {
          setGenerateError("The AI took too long to respond. Please try again.");
          return;
        }
        setGenerateError(
          payload?.error || "Could not build your Execution Kit right now. Please try again.",
        );
        return;
      }

      const newKit: ExecutionKit = {
        id: makeId("kit"),
        original_task: cleaned,
        task_title: payload.kit.task_title,
        category: payload.kit.category,
        micro_step: payload.kit.micro_step,
        step_history: [],
        subject_line: payload.kit.subject_line,
        est_minutes_saved: payload.kit.est_minutes_saved,
        drafts: payload.kit.drafts,
        selected_tone: "direct",
        call_script: payload.kit.call_script,
        checklist: payload.kit.checklist.map((text, idx) => ({
          id: `${Date.now()}-${idx}`,
          text,
          done: false,
        })),
        objections: payload.kit.objections,
        created_at: new Date().toISOString(),
        timer_seconds_left: 180,
      };

      setWorkspace((prev) => ({
        ...prev,
        activeKits: [newKit, ...prev.activeKits],
        activeKitId: newKit.id,
      }));
      setBrainDump("");
      setView("workspace");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setGenerateError("The request timed out. Please try again.");
      } else {
        setGenerateError("Network error while reaching the server. Please check your connection and try again.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsGenerating(false);
    }
  };

  const handleToneChange = (kitId: string, tone: DraftTone) => {
    setWorkspace((prev) => {
      const target = prev.activeKits.find((k) => k.id === kitId);
      if (!target || target.selected_tone === tone) return prev;
      const nextToneShifts = prev.toneShiftsCount + 1;
      const nextStats = computeBadgeStats(
        prev.completedTasks,
        prev.activeDays,
        nextToneShifts,
      );
      const { updated, newlyUnlocked } = evaluateNewBadges(nextStats, prev.unlockedBadges);
      if (newlyUnlocked.length > 0) {
        window.setTimeout(() => showBadgeToast(newlyUnlocked[0]), 50);
      }
      return {
        ...prev,
        toneShiftsCount: nextToneShifts,
        unlockedBadges: updated,
        activeKits: prev.activeKits.map((k) =>
          k.id === kitId ? { ...k, selected_tone: tone } : k,
        ),
      };
    });
  };

  const handleDraftEdit = (kitId: string, tone: DraftTone, text: string) => {
    setWorkspace((prev) => ({
      ...prev,
      activeKits: prev.activeKits.map((k) =>
        k.id === kitId ? { ...k, drafts: { ...k.drafts, [tone]: text } } : k,
      ),
    }));
  };

  const handleToggleChecklist = (kitId: string, itemId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      activeKits: prev.activeKits.map((k) =>
        k.id === kitId
          ? {
              ...k,
              checklist: k.checklist.map((item) =>
                item.id === itemId ? { ...item, done: !item.done } : item,
              ),
            }
          : k,
      ),
    }));
  };

  const handleShrinkStep = async (kit: ExecutionKit) => {
    if (isShrinking) return;
    setIsShrinking(true);
    setShrinkError(null);
    try {
      const response = await fetch("/api/shrink-step", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": workspace.clientId,
        },
        body: JSON.stringify({
          taskTitle: kit.task_title,
          currentStep: kit.micro_step,
          depth: kit.step_history.length + 1,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        micro_step?: string;
        error?: string;
      } | null;

      if (!response.ok || !payload?.micro_step) {
        setShrinkError(payload?.error || "Could not shrink that step right now. Try again in a moment.");
        return;
      }

      setWorkspace((prev) => ({
        ...prev,
        activeKits: prev.activeKits.map((k) =>
          k.id === kit.id
            ? {
                ...k,
                step_history: [...k.step_history, k.micro_step],
                micro_step: payload.micro_step!,
              }
            : k,
        ),
      }));
    } catch {
      setShrinkError("Network error while shrinking the step.");
    } finally {
      setIsShrinking(false);
    }
  };

  const handleGenerateObjections = async (kit: ExecutionKit) => {
    if (isLoadingObjections) return;
    setIsLoadingObjections(true);
    setObjectionsError(null);
    try {
      const response = await fetch("/api/generate-objections", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": workspace.clientId,
        },
        body: JSON.stringify({
          taskTitle: kit.task_title,
          originalTask: kit.original_task,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        objections?: ObjectionHandler[];
        error?: string;
      } | null;

      if (!response.ok || !Array.isArray(payload?.objections)) {
        setObjectionsError(payload?.error || "Could not load pushback replies right now.");
        return;
      }

      setWorkspace((prev) => ({
        ...prev,
        activeKits: prev.activeKits.map((k) =>
          k.id === kit.id ? { ...k, objections: payload.objections } : k,
        ),
      }));
    } catch {
      setObjectionsError("Network error while loading pushback replies.");
    } finally {
      setIsLoadingObjections(false);
    }
  };

  const handleTimerSync = (kitId: string, secondsLeft: number, completed?: boolean) => {
    setWorkspace((prev) => ({
      ...prev,
      activeKits: prev.activeKits.map((k) =>
        k.id === kitId
          ? {
              ...k,
              timer_seconds_left: secondsLeft,
              timer_completed: completed ?? k.timer_completed,
            }
          : k,
      ),
    }));
  };

  const handleTogglePin = (kitId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      activeKits: prev.activeKits.map((k) =>
        k.id === kitId ? { ...k, pinned: !k.pinned } : k,
      ),
    }));
  };

  const handleDeleteKit = (kitId: string) => {
    setWorkspace((prev) => {
      const remaining = prev.activeKits.filter((k) => k.id !== kitId);
      const nextActive = prev.activeKitId === kitId ? (remaining[0]?.id ?? null) : prev.activeKitId;
      return {
        ...prev,
        activeKits: remaining,
        activeKitId: nextActive,
      };
    });
  };

  const handleCompleteKit = (kit: ExecutionKit, usedTimer: boolean) => {
    if (workspace.soundEnabled) {
      playDoneChime();
    }

    const now = new Date();
    const todayKey = getLocalDayKey(now);
    const elapsedMinutes = Math.max(
      1,
      Math.round((now.getTime() - new Date(kit.created_at).getTime()) / 60000),
    );

    const record: CompletedTask = {
      id: makeId("win"),
      task_title: kit.task_title,
      original_task: kit.original_task,
      category: kit.category,
      tone_used: kit.selected_tone,
      completed_at: now.toISOString(),
      completed_day: todayKey,
      used_timer: usedTimer,
      used_shrink: kit.step_history.length > 0,
      elapsed_minutes: elapsedMinutes,
      est_minutes_saved: getKitMinutes(kit),
    };

    let unlockedNow: AchievementBadge[] = [];

    setWorkspace((prev) => {
      const remaining = prev.activeKits.filter((k) => k.id !== kit.id);
      const nextCompleted = [record, ...prev.completedTasks];
      const nextActiveDays = prev.activeDays.includes(todayKey)
        ? prev.activeDays
        : [...prev.activeDays, todayKey].sort();

      const nextStats = computeBadgeStats(nextCompleted, nextActiveDays, prev.toneShiftsCount);
      const { updated, newlyUnlocked } = evaluateNewBadges(nextStats, prev.unlockedBadges);
      unlockedNow = newlyUnlocked;

      return {
        ...prev,
        activeKits: remaining,
        activeKitId: remaining[0]?.id ?? null,
        completedTasks: nextCompleted,
        activeDays: nextActiveDays,
        unlockedBadges: updated,
      };
    });

    setToast({
      kit,
      completedId: record.id,
      taskTitle: kit.task_title,
      unlockedBadges: unlockedNow,
    });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 6500);

    if (unlockedNow.length > 0) {
      window.setTimeout(() => showBadgeToast(unlockedNow[0]), 250);
    }
  };

  const handleUndoCompletion = () => {
    if (!toast) return;
    const { kit, completedId } = toast;
    setWorkspace((prev) => {
      const nextCompleted = prev.completedTasks.filter((t) => t.id !== completedId);
      const daySet = new Set(nextCompleted.map((t) => t.completed_day));
      return {
        ...prev,
        activeKits: [kit, ...prev.activeKits],
        activeKitId: kit.id,
        completedTasks: nextCompleted,
        activeDays: Array.from(daySet).sort(),
      };
    });
    setToast(null);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  };

  const handleStartRouletteKit = (kitId: string, autoStartTimer: boolean) => {
    setWorkspace((prev) => ({ ...prev, activeKitId: kitId }));
    setRouletteOpen(false);
    setView("workspace");
    if (autoStartTimer) {
      window.setTimeout(() => setAutoStartTimerNonce((n) => n + 1), 80);
    }
  };

  const handleExportJson = () => {
    const filename = `donein5-backup-${getLocalDayKey()}.json`;
    const payload = JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        stats,
        workspace,
      },
      null,
      2,
    );
    downloadFile(filename, payload, "application/json;charset=utf-8");
  };

  const handleExportCsv = () => {
    const headers = [
      "Task Title",
      "Category",
      "Tone Used",
      "Est. Minutes Saved",
      "Completed Date",
      "Used Timer",
      "Used Shrink It",
      "Original Prompt",
    ];
    const rows = workspace.completedTasks.map((t) =>
      [
        escapeCsvCell(t.task_title),
        escapeCsvCell(t.category),
        escapeCsvCell(t.tone_used),
        escapeCsvCell(getTaskMinutesSaved(t)),
        escapeCsvCell(t.completed_at),
        escapeCsvCell(t.used_timer ? "Yes" : "No"),
        escapeCsvCell(t.used_shrink ? "Yes" : "No"),
        escapeCsvCell(t.original_task),
      ].join(","),
    );
    const csv = [headers.join(","), ...rows].join("\n");
    downloadFile(`donein5-wins-${getLocalDayKey()}.csv`, csv, "text/csv;charset=utf-8");
  };

  const handleResetWorkspace = () => {
    soundscapeEngine.stop();
    clearWorkspaceStorage();
    setWorkspace(createEmptyWorkspace());
    setBrainDump("");
    setGenerateError(null);
    setShrinkError(null);
    setObjectionsError(null);
    setToast(null);
    setBadgeBanner(null);
    setView("workspace");
  };

  const allClearToday = workspace.activeKits.length === 0 && stats.clearedToday > 0;

  return (
    <div className="flex min-h-screen flex-col text-[#1E1B4B] transition-colors duration-200 dark:text-[#F5F3FF]">
      <Header
        view={view}
        onSelectView={setView}
        queueCount={workspace.activeKits.length}
        winsCount={workspace.completedTasks.length}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
        onNewTask={handleNewTask}
        user={authUser}
        syncStatus={syncStatus}
        onOpenAccount={() => {
          setAuthError(null);
          setAccountOpen(true);
        }}
      />

      <main className="mx-auto w-full max-w-[1180px] flex-1 px-5 py-8 sm:px-6 lg:py-10">
        {view === "workspace" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <h1 className="font-display text-3xl font-bold tracking-tight text-[#1E1B4B] sm:text-5xl dark:text-[#F5F3FF]">
                  Smash the small stuff you keep putting off.
                </h1>
                <p className="mt-3 text-[15px] font-medium leading-relaxed text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
                  Turn any nagging errand, awkward reply, or overdue call into ready-to-send drafts, pushback replies, and one 30-second first move.
                </p>
              </div>
              {!authUser && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAccountOpen(true);
                  }}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border-2 border-[#1E1B4B]/30 bg-white/90 px-3 py-1.5 text-xs font-bold text-[#1E1B4B]/80 transition-colors hover:border-[#1E1B4B] hover:bg-[#FACC15]/40 dark:border-[#4C4591] dark:bg-[#1D193A] dark:text-[#DDD6FE] dark:hover:border-[#FACC15]"
                >
                  <CloudOff className="h-3.5 w-3.5 stroke-[2.5] text-[#8B5CF6] dark:text-[#FACC15]" />
                  <span>Guest Mode (Local)</span>
                  <span className="text-[#8B5CF6] underline dark:text-[#FACC15]">Sync</span>
                </button>
              )}
            </div>

            <BrainClutterMeter
              clutter={clutter}
              queueCount={workspace.activeKits.length}
              clearedToday={stats.clearedToday}
              onSpinRoulette={() => setRouletteOpen(true)}
              onOpenReceipt={() => setReceiptOpen(true)}
            />

            <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
              {/* Primary Workspace Column */}
              <div className="space-y-6 lg:col-span-8">
                <BrainDumpInput
                  value={brainDump}
                  onChange={setBrainDump}
                  onSubmit={handleGenerateKit}
                  isGenerating={isGenerating}
                  error={generateError}
                  onDismissError={() => setGenerateError(null)}
                  quota={quota}
                  inputRef={inputRef}
                />

                {isGenerating ? (
                  <div
                    aria-live="polite"
                    className="pop-card bg-white p-6 dark:bg-[#1D193A]"
                  >
                    <p className="inline-block rounded-full border-2 border-[#1E1B4B] bg-[#FACC15] px-3 py-0.5 text-xs font-bold text-[#1E1B4B]">
                      Building your Execution Kit...
                    </p>
                    <div className="mt-4 space-y-3 animate-pulse">
                      <div className="h-8 w-2/3 rounded-xl bg-[#8B5CF6]/25" />
                      <div className="h-4 w-full rounded-lg bg-[#FACC15]/30" />
                      <div className="mt-6 h-24 w-full rounded-2xl bg-[#FF6B6B]/20" />
                      <div className="grid gap-4 pt-2 sm:grid-cols-2">
                        <div className="h-20 rounded-2xl bg-[#8B5CF6]/20" />
                        <div className="h-20 rounded-2xl bg-[#10B981]/20" />
                      </div>
                    </div>
                  </div>
                ) : activeKit ? (
                  <ExecutionKitCard
                    kit={activeKit}
                    soundEnabled={workspace.soundEnabled}
                    soundscapeMode={workspace.soundscapeMode}
                    soundscapeVolume={workspace.soundscapeVolume}
                    onSetSoundscape={handleSetSoundscape}
                    onSetSoundscapeVolume={handleSetSoundscapeVolume}
                    autoStartTimerNonce={autoStartTimerNonce}
                    isShrinking={isShrinking}
                    shrinkError={shrinkError}
                    isLoadingObjections={isLoadingObjections}
                    objectionsError={objectionsError}
                    onToneChange={handleToneChange}
                    onDraftEdit={handleDraftEdit}
                    onToggleChecklist={handleToggleChecklist}
                    onShrinkStep={handleShrinkStep}
                    onGenerateObjections={handleGenerateObjections}
                    onTimerSync={handleTimerSync}
                    onTogglePin={handleTogglePin}
                    onDelete={handleDeleteKit}
                    onComplete={handleCompleteKit}
                    onDismissShrinkError={() => setShrinkError(null)}
                  />
                ) : allClearToday ? (
                  <section className="pop-card bg-[#10B981] p-6 text-[#1E1B4B] sm:p-8">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <span className="inline-block rounded-full border-2 border-[#1E1B4B] bg-[#FACC15] px-3 py-0.5 text-xs font-bold">
                          Clear mind · 0% clutter
                        </span>
                        <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
                          You smashed your entire queue for today!
                        </h2>
                        <p className="mt-1.5 max-w-[54ch] text-sm font-semibold leading-relaxed opacity-90">
                          {stats.clearedToday} {stats.clearedToday === 1 ? "task" : "tasks"} crushed and roughly {stats.minutesSavedToday} minutes of mental stress saved. Grab your shareable Receipt of Relief below.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReceiptOpen(true)}
                        className="pop-btn inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-2xl bg-[#FACC15] px-5 py-3 text-sm font-bold text-[#1E1B4B]"
                      >
                        <Receipt className="h-4 w-4 stroke-[2.5]" />
                        <span>View Receipt of Relief</span>
                      </button>
                    </div>
                  </section>
                ) : (
                  <section className="pop-card bg-white p-6 sm:p-8 dark:bg-[#1D193A]">
                    <h2 className="font-display text-xl font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
                      Ready when you are
                    </h2>
                    <p className="mt-1.5 max-w-[58ch] text-sm font-medium leading-relaxed text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
                      Type or dictate a task above — or click one of the colorful starter chips — to generate your first Execution Kit. No sign-up required.
                    </p>
                    <div className="mt-6 grid gap-4 sm:grid-cols-3">
                      <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#FACC15] p-4 text-[#1E1B4B] dark:border-[#4C4591]">
                        <p className="font-mono text-xs font-bold tabular-nums">01.</p>
                        <p className="mt-1 font-display text-base font-bold">30-second start</p>
                        <p className="mt-1 text-xs font-medium opacity-90">
                          Shrinks vague dread into one tiny action.
                        </p>
                      </div>
                      <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#FF6B6B] p-4 text-[#1E1B4B] dark:border-[#4C4591]">
                        <p className="font-mono text-xs font-bold tabular-nums">02.</p>
                        <p className="mt-1 font-display text-base font-bold">Tones &amp; pushbacks</p>
                        <p className="mt-1 text-xs font-medium opacity-90">
                          Sweet, Straight, or Boss Mode plus replies if they say no.
                        </p>
                      </div>
                      <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#10B981] p-4 text-[#1E1B4B] dark:border-[#4C4591]">
                        <p className="font-mono text-xs font-bold tabular-nums">03.</p>
                        <p className="mt-1 font-display text-base font-bold">Receipt of Relief</p>
                        <p className="mt-1 text-xs font-medium opacity-90">
                          Smash your queue, earn XP, and share your win.
                        </p>
                      </div>
                    </div>
                  </section>
                )}
              </div>

              {/* Companion Sidebar */}
              <div className="lg:col-span-4">
                <SidebarMomentum
                  stats={stats}
                  activeDays={workspace.activeDays}
                  unlockedBadges={workspace.unlockedBadges}
                  activeKits={workspace.activeKits}
                  activeKitId={activeKit?.id ?? null}
                  completedTasks={workspace.completedTasks}
                  onSelectKit={(kitId) => {
                    setWorkspace((prev) => ({ ...prev, activeKitId: kitId }));
                    setShrinkError(null);
                    setObjectionsError(null);
                  }}
                  onViewQueue={() => setView("queue")}
                  onViewWins={() => setView("wins")}
                />
              </div>
            </div>
          </div>
        )}

        {view === "queue" && (
          <QueueView
            kits={workspace.activeKits}
            activeKitId={activeKit?.id ?? null}
            onOpenKit={(kitId) => {
              setWorkspace((prev) => ({ ...prev, activeKitId: kitId }));
              setView("workspace");
            }}
            onTogglePin={handleTogglePin}
            onDelete={handleDeleteKit}
            onSpinRoulette={() => setRouletteOpen(true)}
            onGoToWorkspace={handleNewTask}
          />
        )}

        {view === "wins" && (
          <WinsRewardsView
            completedTasks={workspace.completedTasks}
            activeDays={workspace.activeDays}
            unlockedBadges={workspace.unlockedBadges}
            stats={stats}
            onExportCsv={handleExportCsv}
            onOpenReceipt={() => setReceiptOpen(true)}
            onGoToWorkspace={handleNewTask}
          />
        )}

        {view === "how" && <HowItWorksView onGoToWorkspace={handleNewTask} />}
      </main>

      <footer className="mt-12 border-t-2 border-[#1E1B4B] bg-[#FFFDF7] dark:border-[#4C4591] dark:bg-[#131126]">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-4 px-5 py-6 text-xs font-bold text-[#1E1B4B]/70 sm:px-6 dark:text-[#C4B5FD]">
          <p>DoneIn5 · Local-first anti-procrastination arcade</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setView("how")}
              className="cursor-pointer transition-colors hover:text-[#8B5CF6] dark:hover:text-[#FACC15]"
            >
              How it works
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="cursor-pointer transition-colors hover:text-[#8B5CF6] dark:hover:text-[#FACC15]"
            >
              Settings &amp; Export
            </button>
          </div>
        </div>
      </footer>

      {/* Completion Toast with Undo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-done-pop fixed right-5 bottom-5 left-5 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border-2 border-[#1E1B4B] bg-[#10B981] px-4 py-3 text-sm font-bold text-[#1E1B4B] shadow-[4px_4px_0px_#1E1B4B]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 stroke-[2.5]" />
            <p className="truncate">
              Smashed {toast.taskTitle}!{" "}
              <span className="ml-1 inline-block rounded-full border border-[#1E1B4B] bg-[#FACC15] px-2 py-0.5 font-mono text-[11px] font-bold text-[#1E1B4B]">
                +50 XP
              </span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleUndoCompletion}
              className="pop-btn-sm inline-flex cursor-pointer items-center gap-1 rounded-xl bg-white px-2.5 py-1 text-xs font-bold text-[#1E1B4B]"
            >
              <Undo2 className="h-3 w-3 stroke-[2.5]" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer opacity-75 hover:opacity-100"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      )}

      {/* Newly Unlocked XP Badge Banner */}
      {badgeBanner && (
        <div
          role="status"
          aria-live="polite"
          className="animate-done-pop pop-card fixed right-5 bottom-22 z-40 flex w-[calc(100%-2.5rem)] max-w-sm items-start gap-3 bg-[#FACC15] p-4 text-[#1E1B4B]"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#1E1B4B] bg-white text-[#1E1B4B]">
            <BadgeIcon iconKey={badgeBanner.iconKey} className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wide opacity-80">
              XP badge unlocked
            </p>
            <p className="font-display text-base font-bold">
              {badgeBanner.title}
            </p>
            <p className="mt-0.5 text-xs font-medium opacity-85">
              {badgeBanner.description}
            </p>
            <button
              type="button"
              onClick={() => {
                setView("wins");
                setBadgeBanner(null);
              }}
              className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-bold underline"
            >
              <span>View rewards</span>
              <ArrowRight className="h-3 w-3 stroke-[2.5]" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setBadgeBanner(null)}
            aria-label="Dismiss badge notification"
            className="cursor-pointer opacity-75 hover:opacity-100"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      )}

      <DecisionRouletteModal
        open={rouletteOpen}
        kits={workspace.activeKits}
        onClose={() => setRouletteOpen(false)}
        onStartKit={handleStartRouletteKit}
      />

      <ReceiptOfReliefModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        completedTasks={workspace.completedTasks}
        stats={stats}
        queueCount={workspace.activeKits.length}
        clutterPercent={clutter.percent}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onSetTheme={setTheme}
        soundEnabled={workspace.soundEnabled}
        onToggleSound={() =>
          setWorkspace((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
        }
        totalQueue={workspace.activeKits.length}
        totalWins={workspace.completedTasks.length}
        onExportJson={handleExportJson}
        onExportCsv={handleExportCsv}
        onResetWorkspace={handleResetWorkspace}
      />

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        user={authUser}
        isConfigured={isFirebaseConfigured}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        authBusy={authBusy}
        authError={authError}
        onClearError={() => setAuthError(null)}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onSyncNow={handleSyncNow}
        queueCount={workspace.activeKits.length}
        winsCount={workspace.completedTasks.length}
        streak={stats.currentStreak}
      />
    </div>
  );
}
