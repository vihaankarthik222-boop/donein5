export type TaskCategory = "Message" | "Phone Call" | "Admin/Errand" | "Personal";

export type DraftTone = "polite" | "direct" | "firm";

export type AppView = "workspace" | "queue" | "wins" | "how";

export type ThemeMode = "light" | "dark";

export type SoundscapeMode = "off" | "rain" | "brown";

export interface ExecutionDrafts {
  polite: string;
  direct: string;
  firm: string;
}

export interface ObjectionHandler {
  scenario: string;
  reply: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface ExecutionKit {
  id: string;
  original_task: string;
  task_title: string;
  category: TaskCategory;
  micro_step: string;
  step_history: string[];
  subject_line: string;
  est_minutes_saved?: number;
  drafts: ExecutionDrafts;
  selected_tone: DraftTone;
  call_script: string[];
  checklist: ChecklistItem[];
  objections?: ObjectionHandler[];
  created_at: string;
  pinned?: boolean;
  timer_seconds_left: number;
  timer_completed?: boolean;
}

export interface CompletedTask {
  id: string;
  task_title: string;
  original_task: string;
  category: TaskCategory;
  tone_used: DraftTone;
  completed_at: string;
  completed_day: string; // YYYY-MM-DD in local time
  used_timer: boolean;
  used_shrink: boolean;
  elapsed_minutes: number;
  est_minutes_saved?: number;
}

export interface QuotaInfo {
  limit: number;
  used: number;
  remaining: number;
  resetAt: string;
}

export interface BadgeStats {
  totalCleared: number;
  currentStreak: number;
  longestStreak: number;
  clearedToday: number;
  uniqueActiveDays: number;
  minutesSavedThisWeek: number;
  minutesSavedTotal: number;
  minutesSavedToday: number;
  categoriesCleared: Record<TaskCategory, number>;
  timerWins: number;
  shrinkWins: number;
  toneShiftsCount: number;
  earlyBirdWins: number;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  milestoneLabel: string;
  iconKey:
    | "first-step"
    | "hat-trick"
    | "steady-3"
    | "week-warrior"
    | "fortnight"
    | "weight-lifter"
    | "closer-25"
    | "timer-pro"
    | "tiny-steps"
    | "smooth-talker"
    | "phone-brave"
    | "all-rounder";
  progress: (stats: BadgeStats) => { current: number; target: number };
}

export interface WorkspaceState {
  activeKits: ExecutionKit[];
  activeKitId: string | null;
  completedTasks: CompletedTask[];
  activeDays: string[]; // sorted unique YYYY-MM-DD local dates
  unlockedBadges: Record<string, string>; // badgeId -> ISO timestamp unlocked
  toneShiftsCount: number;
  soundEnabled: boolean;
  soundscapeMode: SoundscapeMode;
  soundscapeVolume: number; // 0 to 1
  clientId: string;
}

export interface AuthUserProfile {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
}

export type SyncStatus = "local" | "syncing" | "synced" | "error";

