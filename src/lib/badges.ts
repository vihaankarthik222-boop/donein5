import type {
  AchievementBadge,
  BadgeStats,
  CompletedTask,
  ExecutionKit,
  TaskCategory,
} from "../types";

export function getLocalDayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function estimateMinutesForCategory(category: TaskCategory): number {
  switch (category) {
    case "Phone Call":
      return 18;
    case "Admin/Errand":
      return 15;
    case "Message":
      return 12;
    case "Personal":
      return 12;
  }
}

export function getKitMinutes(kit: Pick<ExecutionKit, "category" | "est_minutes_saved">): number {
  if (typeof kit.est_minutes_saved === "number" && Number.isFinite(kit.est_minutes_saved)) {
    return Math.min(30, Math.max(5, Math.round(kit.est_minutes_saved)));
  }
  return estimateMinutesForCategory(kit.category);
}

export function getTaskMinutesSaved(
  task: Pick<CompletedTask, "category" | "est_minutes_saved">,
): number {
  if (typeof task.est_minutes_saved === "number" && Number.isFinite(task.est_minutes_saved)) {
    return Math.min(30, Math.max(5, Math.round(task.est_minutes_saved)));
  }
  return estimateMinutesForCategory(task.category);
}

export interface BrainClutterState {
  percent: number; // 0..100
  label: "Clear mind" | "Light load" | "Busy mind" | "Heavy clutter";
  queuedMinutes: number;
  tone: "clear" | "light" | "busy" | "heavy";
}

export function computeBrainClutter(activeKits: ExecutionKit[]): BrainClutterState {
  if (activeKits.length === 0) {
    return { percent: 0, label: "Clear mind", queuedMinutes: 0, tone: "clear" };
  }
  let score = 0;
  let queuedMinutes = 0;
  for (const kit of activeKits) {
    const mins = getKitMinutes(kit);
    queuedMinutes += mins;
    score += kit.category === "Phone Call" ? 26 : kit.category === "Admin/Errand" ? 22 : 18;
  }
  const percent = Math.min(100, score);
  if (percent <= 26) {
    return { percent, label: "Light load", queuedMinutes, tone: "light" };
  }
  if (percent <= 60) {
    return { percent, label: "Busy mind", queuedMinutes, tone: "busy" };
  }
  return { percent, label: "Heavy clutter", queuedMinutes, tone: "heavy" };
}

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDayKey(dt);
}

export function computeStreaks(activeDaysInput: string[]): {
  currentStreak: number;
  longestStreak: number;
  todayActive: boolean;
} {
  const uniqueDays = Array.from(new Set(activeDaysInput)).sort();
  if (uniqueDays.length === 0) {
    return { currentStreak: 0, longestStreak: 0, todayActive: false };
  }

  const daySet = new Set(uniqueDays);
  const today = getLocalDayKey();
  const yesterday = shiftDayKey(today, -1);
  const todayActive = daySet.has(today);

  let currentStreak = 0;
  let cursor = todayActive ? today : daySet.has(yesterday) ? yesterday : "";
  while (cursor && daySet.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDayKey(cursor, -1);
  }

  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < uniqueDays.length; i++) {
    if (i === 0) {
      run = 1;
    } else if (shiftDayKey(uniqueDays[i - 1], 1) === uniqueDays[i]) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) {
      longestStreak = run;
    }
  }

  return { currentStreak, longestStreak, todayActive };
}

export function computeLast7Days(
  activeDaysInput: string[],
  completedTasks: CompletedTask[] = [],
): Array<{
  dayKey: string;
  label: string;
  active: boolean;
  isToday: boolean;
  count: number;
  minutes: number;
}> {
  const daySet = new Set(activeDaysInput);
  const counts = new Map<string, number>();
  const minutesMap = new Map<string, number>();

  for (const task of completedTasks) {
    counts.set(task.completed_day, (counts.get(task.completed_day) || 0) + 1);
    minutesMap.set(
      task.completed_day,
      (minutesMap.get(task.completed_day) || 0) + getTaskMinutesSaved(task),
    );
  }

  const today = getLocalDayKey();
  const letters = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const result = [];
  for (let i = -6; i <= 0; i++) {
    const dayKey = shiftDayKey(today, i);
    const [y, m, d] = dayKey.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const count = counts.get(dayKey) || 0;
    result.push({
      dayKey,
      label: letters[dt.getDay()],
      active: daySet.has(dayKey) || count > 0,
      isToday: i === 0,
      count,
      minutes: minutesMap.get(dayKey) || 0,
    });
  }
  return result;
}

export function computeBadgeStats(
  completedTasks: CompletedTask[],
  activeDays: string[],
  toneShiftsCount: number,
): BadgeStats {
  const today = getLocalDayKey();
  const weekCutoff = shiftDayKey(today, -6);
  const { currentStreak, longestStreak } = computeStreaks(activeDays);
  const categoriesCleared: Record<TaskCategory, number> = {
    Message: 0,
    "Phone Call": 0,
    "Admin/Errand": 0,
    Personal: 0,
  };

  let clearedToday = 0;
  let timerWins = 0;
  let shrinkWins = 0;
  let earlyBirdWins = 0;
  let minutesSavedThisWeek = 0;
  let minutesSavedTotal = 0;
  let minutesSavedToday = 0;

  for (const task of completedTasks) {
    const mins = getTaskMinutesSaved(task);
    minutesSavedTotal += mins;
    if (task.completed_day >= weekCutoff) {
      minutesSavedThisWeek += mins;
    }
    if (task.completed_day === today) {
      clearedToday += 1;
      minutesSavedToday += mins;
    }
    if (task.category in categoriesCleared) {
      categoriesCleared[task.category] += 1;
    }
    if (task.used_timer) timerWins += 1;
    if (task.used_shrink) shrinkWins += 1;
    const hour = new Date(task.completed_at).getHours();
    if (hour >= 5 && hour < 10) earlyBirdWins += 1;
  }

  return {
    totalCleared: completedTasks.length,
    currentStreak,
    longestStreak,
    clearedToday,
    uniqueActiveDays: new Set(activeDays).size,
    minutesSavedThisWeek,
    minutesSavedTotal,
    minutesSavedToday,
    categoriesCleared,
    timerWins,
    shrinkWins,
    toneShiftsCount,
    earlyBirdWins,
  };
}

export function pickEasiestKit(kits: ExecutionKit[], excludeId?: string): ExecutionKit | null {
  if (kits.length === 0) return null;
  const pool = excludeId && kits.length > 1 ? kits.filter((k) => k.id !== excludeId) : kits;
  const score = (k: ExecutionKit) => {
    const catBonus =
      k.category === "Message" ? 0 : k.category === "Personal" ? 2 : k.category === "Admin/Errand" ? 4 : 7;
    return getKitMinutes(k) + catBonus;
  };
  const ranked = [...pool].sort((a, b) => score(a) - score(b));
  const minScore = score(ranked[0]);
  const easiestBand = ranked.filter((k) => score(k) <= minScore + 4);
  return easiestBand[Math.floor(Math.random() * easiestBand.length)] || ranked[0];
}

export const ACHIEVEMENT_BADGES: AchievementBadge[] = [
  {
    id: "first-weight-off",
    title: "First Weight Off",
    description: "Finished your first procrastinated task.",
    milestoneLabel: "1 task cleared",
    iconKey: "first-step",
    progress: (s) => ({ current: Math.min(s.totalCleared, 1), target: 1 }),
  },
  {
    id: "three-in-one-day",
    title: "Hat Trick",
    description: "Cleared three nagging tasks in a single day.",
    milestoneLabel: "3 tasks in 1 day",
    iconKey: "hat-trick",
    progress: (s) => ({ current: Math.min(s.clearedToday, 3), target: 3 }),
  },
  {
    id: "streak-3",
    title: "Three-Day Spark",
    description: "Showed up and finished a task 3 days in a row.",
    milestoneLabel: "3-day streak",
    iconKey: "steady-3",
    progress: (s) => ({ current: Math.min(Math.max(s.currentStreak, s.longestStreak), 3), target: 3 }),
  },
  {
    id: "streak-7",
    title: "Unstoppable Week",
    description: "Kept a 7-day daily completion streak alive.",
    milestoneLabel: "7-day streak",
    iconKey: "week-warrior",
    progress: (s) => ({ current: Math.min(Math.max(s.currentStreak, s.longestStreak), 7), target: 7 }),
  },
  {
    id: "streak-14",
    title: "Ironclad Habit",
    description: "Two full weeks of clearing mental weight.",
    milestoneLabel: "14-day streak",
    iconKey: "fortnight",
    progress: (s) => ({ current: Math.min(Math.max(s.currentStreak, s.longestStreak), 14), target: 14 }),
  },
  {
    id: "weight-lifter-10",
    title: "Ten Done",
    description: "Cleared 10 tasks off your mind for good.",
    milestoneLabel: "10 tasks cleared",
    iconKey: "weight-lifter",
    progress: (s) => ({ current: Math.min(s.totalCleared, 10), target: 10 }),
  },
  {
    id: "closer-25",
    title: "Clean Slate",
    description: "Finished 25 life-admin tasks with DoneIn5.",
    milestoneLabel: "25 tasks cleared",
    iconKey: "closer-25",
    progress: (s) => ({ current: Math.min(s.totalCleared, 25), target: 25 }),
  },
  {
    id: "beat-the-clock",
    title: "Beat the Clock",
    description: "Completed a task using the 3-minute focus timer.",
    milestoneLabel: "1 timed clear",
    iconKey: "timer-pro",
    progress: (s) => ({ current: Math.min(s.timerWins, 1), target: 1 }),
  },
  {
    id: "tiny-steps",
    title: "Shrink Master",
    description: "Used Shrink It to break inertia and still finished.",
    milestoneLabel: "1 shrunk win",
    iconKey: "tiny-steps",
    progress: (s) => ({ current: Math.min(s.shrinkWins, 1), target: 1 }),
  },
  {
    id: "phone-brave",
    title: "Call Courage",
    description: "Finished a dreaded phone call task.",
    milestoneLabel: "1 phone call",
    iconKey: "phone-brave",
    progress: (s) => ({ current: Math.min(s.categoriesCleared["Phone Call"], 1), target: 1 }),
  },
  {
    id: "tone-craft",
    title: "Right Words",
    description: "Compared message tones 5 times to find the best fit.",
    milestoneLabel: "5 tone shifts",
    iconKey: "smooth-talker",
    progress: (s) => ({ current: Math.min(s.toneShiftsCount, 5), target: 5 }),
  },
  {
    id: "all-rounder",
    title: "Full Spectrum",
    description: "Cleared at least one task across all four categories.",
    milestoneLabel: "4 categories",
    iconKey: "all-rounder",
    progress: (s) => {
      const count = (Object.values(s.categoriesCleared) as number[]).filter((n) => n > 0).length;
      return { current: count, target: 4 };
    },
  },
];

export function evaluateNewBadges(
  stats: BadgeStats,
  existingUnlocked: Record<string, string>,
): { updated: Record<string, string>; newlyUnlocked: AchievementBadge[] } {
  const updated = { ...existingUnlocked };
  const newlyUnlocked: AchievementBadge[] = [];
  const nowIso = new Date().toISOString();

  for (const badge of ACHIEVEMENT_BADGES) {
    if (updated[badge.id]) continue;
    const { current, target } = badge.progress(stats);
    if (current >= target) {
      updated[badge.id] = nowIso;
      newlyUnlocked.push(badge);
    }
  }

  return { updated, newlyUnlocked };
}
