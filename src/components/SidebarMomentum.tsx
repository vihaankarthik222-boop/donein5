import { ArrowRight, Check, Flame, Pin } from "lucide-react";
import type { BadgeStats, CompletedTask, ExecutionKit } from "../types";
import { ACHIEVEMENT_BADGES, computeLast7Days } from "../lib/badges";
import { BadgeIcon } from "../lib/badgeIcons";
import { CATEGORY_POP_STYLES } from "../lib/popTheme";

interface SidebarMomentumProps {
  stats: BadgeStats;
  activeDays: string[];
  unlockedBadges: Record<string, string>;
  activeKits: ExecutionKit[];
  activeKitId: string | null;
  completedTasks: CompletedTask[];
  onSelectKit: (kitId: string) => void;
  onViewQueue: () => void;
  onViewWins: () => void;
}

export function SidebarMomentum({
  stats,
  activeDays,
  unlockedBadges,
  activeKits,
  activeKitId,
  completedTasks,
  onSelectKit,
  onViewQueue,
  onViewWins,
}: SidebarMomentumProps) {
  const last7 = computeLast7Days(activeDays, completedTasks);
  const maxDayCount = Math.max(1, ...last7.map((d) => d.count));
  const unlockedCount = Object.keys(unlockedBadges).length;

  const nextBadge = ACHIEVEMENT_BADGES.filter((b) => !unlockedBadges[b.id])
    .map((b) => {
      const p = b.progress(stats);
      return { badge: b, ...p, ratio: p.target > 0 ? p.current / p.target : 0 };
    })
    .sort((a, b) => b.ratio - a.ratio)[0];

  const sortedQueue = [...activeKits].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const recentWins = completedTasks.slice(0, 3);

  return (
    <aside className="space-y-6">
      {/* Momentum & Streak Card */}
      <div className="pop-card bg-white p-5 dark:bg-[#1D193A]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
            Momentum
          </h3>
          <button
            type="button"
            onClick={onViewWins}
            title={`${unlockedCount}/${ACHIEVEMENT_BADGES.length} achievement badges unlocked`}
            className="cursor-pointer rounded-full border-2 border-[#1E1B4B] bg-[#FACC15] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#1E1B4B] transition-transform hover:-translate-y-0.5 dark:border-[#4C4591]"
          >
            {stats.totalCleared * 50} XP
          </button>
        </div>

        {/* Highlighted Mint Pop stress-saved tile */}
        <div className="mt-4 rounded-2xl border-2 border-[#1E1B4B] bg-[#10B981] px-4 py-3 text-[#1E1B4B] dark:border-[#4C4591]">
          <p className="font-mono text-2xl font-bold tabular-nums">
            {stats.minutesSavedThisWeek}m
          </p>
          <p className="text-xs font-bold opacity-90">
            of stress saved this week
          </p>
        </div>

        {/* Streak + Stats tiles */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#FFFDF7] p-2.5 text-center dark:border-[#4C4591] dark:bg-[#131126]">
            <p className="font-mono text-xl font-bold tabular-nums text-[#1E1B4B] dark:text-[#F5F3FF]">
              {stats.totalCleared}
            </p>
            <p className="text-[11px] font-bold text-[#1E1B4B]/70 dark:text-[#C4B5FD]">Cleared</p>
          </div>
          <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#FACC15] p-2.5 text-center text-[#1E1B4B] dark:border-[#4C4591]">
            <p className="inline-flex items-center justify-center gap-0.5 font-mono text-xl font-bold tabular-nums">
              {stats.currentStreak}
              <Flame className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            </p>
            <p className="text-[11px] font-bold">Streak</p>
          </div>
          <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#FFFDF7] p-2.5 text-center dark:border-[#4C4591] dark:bg-[#131126]">
            <p className="font-mono text-xl font-bold tabular-nums text-[#1E1B4B] dark:text-[#F5F3FF]">
              {stats.clearedToday}
            </p>
            <p className="text-[11px] font-bold text-[#1E1B4B]/70 dark:text-[#C4B5FD]">Today</p>
          </div>
        </div>

        {/* 7-Day Momentum Bar Chart */}
        <div className="mt-5 border-t-2 border-dashed border-[#1E1B4B]/20 pt-4 dark:border-[#4C4591]/50">
          <div className="mb-3 flex items-center justify-between text-xs font-bold text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
            <span>7-day momentum</span>
            <span>Best: {stats.longestStreak}d</span>
          </div>
          <div className="grid grid-cols-7 items-end gap-1.5">
            {last7.map((d) => {
              const barHeight = d.count > 0 ? Math.max(20, Math.round((d.count / maxDayCount) * 52)) : 8;
              return (
                <div
                  key={d.dayKey}
                  title={`${d.dayKey}: ${d.count} cleared (~${d.minutes}m saved)`}
                  className="flex flex-col items-center gap-1.5"
                >
                  <span className="font-mono text-[10px] font-bold tabular-nums text-[#1E1B4B]/80 dark:text-[#FACC15]">
                    {d.count > 0 ? d.count : ""}
                  </span>
                  <div className="flex h-[52px] w-full items-end justify-center">
                    <div
                      className={`w-full max-w-[24px] rounded-t-lg border-2 border-[#1E1B4B] transition-all duration-300 dark:border-[#4C4591] ${
                        d.count > 0
                          ? "bg-[#8B5CF6]"
                          : d.isToday
                            ? "bg-[#FACC15]/40"
                            : "bg-[#FFFDF7] dark:bg-[#131126]"
                      }`}
                      style={{ height: `${barHeight}px` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-bold ${
                      d.isToday
                        ? "text-[#8B5CF6] dark:text-[#FACC15]"
                        : "text-[#1E1B4B]/65 dark:text-[#C4B5FD]"
                    }`}
                  >
                    {d.label.slice(0, 1)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Next Badge Preview */}
        {nextBadge && (
          <div className="mt-4 border-t-2 border-dashed border-[#1E1B4B]/20 pt-4 dark:border-[#4C4591]/50">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E1B4B] bg-[#FACC15] text-[#1E1B4B] dark:border-[#4C4591]">
                <BadgeIcon iconKey={nextBadge.badge.iconKey} className="h-5 w-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-xs font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
                    Next: {nextBadge.badge.title}
                  </p>
                  <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#1E1B4B]/70 dark:text-[#FACC15]">
                    {nextBadge.current}/{nextBadge.target}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                  {nextBadge.badge.milestoneLabel}
                </p>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full border-2 border-[#1E1B4B] bg-[#FFFDF7] dark:border-[#4C4591] dark:bg-[#131126]">
                  <div
                    className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round(nextBadge.ratio * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Active Queue Preview */}
      {sortedQueue.length > 0 && (
        <div className="pop-card bg-white p-5 dark:bg-[#1D193A]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
              Your queue
            </h3>
            {sortedQueue.length > 1 && (
              <button
                type="button"
                onClick={onViewQueue}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#8B5CF6] hover:underline dark:text-[#FACC15]"
              >
                <span>View all</span>
                <ArrowRight className="h-3 w-3 stroke-[2.5]" />
              </button>
            )}
          </div>
          <ul className="mt-3 space-y-2">
            {sortedQueue.slice(0, 5).map((item) => {
              const selected = item.id === activeKitId;
              const style = CATEGORY_POP_STYLES[item.category] ?? CATEGORY_POP_STYLES["Admin/Errand"];
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectKit(item.id)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2 text-left transition-all ${
                      selected
                        ? "border-[#1E1B4B] bg-[#8B5CF6]/15 text-[#1E1B4B] dark:border-[#FACC15] dark:bg-[#8B5CF6]/25 dark:text-[#F5F3FF]"
                        : "border-transparent bg-[#FFFDF7] text-[#1E1B4B] hover:border-[#1E1B4B]/40 dark:bg-[#131126] dark:text-[#DDD6FE] dark:hover:border-[#4C4591]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-3 w-3 shrink-0 rounded-full border border-[#1E1B4B] ${style.accentDot}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{item.task_title}</p>
                        <p className="text-[11px] font-semibold text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                          {item.category}
                        </p>
                      </div>
                    </div>
                    {item.pinned && (
                      <Pin className="h-3.5 w-3.5 shrink-0 stroke-[2.5] text-[#8B5CF6] dark:text-[#FACC15]" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Recent Wins Preview */}
      {recentWins.length > 0 && (
        <div className="pop-card bg-white p-5 dark:bg-[#1D193A]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
              Recent wins
            </h3>
            <button
              type="button"
              onClick={onViewWins}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#047857] hover:underline dark:text-[#34D399]"
            >
              <span>All wins</span>
              <ArrowRight className="h-3 w-3 stroke-[2.5]" />
            </button>
          </div>
          <ul className="mt-3 space-y-2.5">
            {recentWins.map((win) => (
              <li key={win.id} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#1E1B4B] bg-[#10B981] text-[#1E1B4B]">
                  <Check className="h-3 w-3 stroke-[3.5]" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
                    {win.task_title}
                  </p>
                  <p className="text-xs font-medium text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                    {win.category}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
