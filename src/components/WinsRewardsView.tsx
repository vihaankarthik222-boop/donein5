import { useState } from "react";
import { Download, Flame, Receipt, Search } from "lucide-react";
import type { BadgeStats, CompletedTask, TaskCategory } from "../types";
import { ACHIEVEMENT_BADGES, computeLast7Days, getTaskMinutesSaved } from "../lib/badges";
import { BadgeIcon } from "../lib/badgeIcons";
import { CATEGORY_POP_STYLES } from "../lib/popTheme";

interface WinsRewardsViewProps {
  completedTasks: CompletedTask[];
  activeDays: string[];
  unlockedBadges: Record<string, string>;
  stats: BadgeStats;
  onExportCsv: () => void;
  onOpenReceipt: () => void;
  onGoToWorkspace: () => void;
}

const CATEGORY_ORDER: TaskCategory[] = ["Message", "Phone Call", "Admin/Errand", "Personal"];

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function WinsRewardsView({
  completedTasks,
  activeDays,
  unlockedBadges,
  stats,
  onExportCsv,
  onOpenReceipt,
  onGoToWorkspace,
}: WinsRewardsViewProps) {
  const [badgeFilter, setBadgeFilter] = useState<"all" | "unlocked" | "locked">("all");
  const [query, setQuery] = useState("");

  const last7 = computeLast7Days(activeDays, completedTasks);
  const maxDayCount = Math.max(1, ...last7.map((d) => d.count));
  const unlockedCount = Object.keys(unlockedBadges).length;

  const filteredBadges = ACHIEVEMENT_BADGES.filter((badge) => {
    const isUnlocked = Boolean(unlockedBadges[badge.id]);
    if (badgeFilter === "unlocked" && !isUnlocked) return false;
    if (badgeFilter === "locked" && isUnlocked) return false;
    return true;
  });

  const filteredWins = completedTasks.filter((win) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      win.task_title.toLowerCase().includes(q) ||
      win.original_task.toLowerCase().includes(q) ||
      win.category.toLowerCase().includes(q)
    );
  });

  const maxCategoryCount = Math.max(
    1,
    ...CATEGORY_ORDER.map((c) => stats.categoriesCleared[c] || 0),
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1E1B4B] sm:text-4xl dark:text-[#F5F3FF]">
            Wins &amp; Streaks
          </h1>
          <p className="mt-1 text-sm font-medium text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
            Every nagging task you smash stays saved locally in your browser.
          </p>
        </div>

        {completedTasks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenReceipt}
              className="pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#10B981] px-4 py-2 text-xs font-bold text-[#1E1B4B]"
            >
              <Receipt className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Share receipt</span>
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl bg-white px-4 py-2 text-xs font-bold text-[#1E1B4B] dark:bg-[#1D193A] dark:text-[#F5F3FF]"
            >
              <Download className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Export CSV</span>
            </button>
          </div>
        )}
      </div>

      {/* Color-Blocked Arcade KPI Tiles */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="pop-card bg-[#10B981] p-5 text-[#1E1B4B]">
          <p className="text-xs font-bold opacity-85">Stress saved (7d)</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums">
            {stats.minutesSavedThisWeek}
            <span className="ml-1 font-sans text-sm font-bold">mins</span>
          </p>
        </div>
        <div className="pop-card bg-[#FACC15] p-5 text-[#1E1B4B]">
          <p className="text-xs font-bold opacity-85">Current streak</p>
          <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-3xl font-bold tabular-nums">
            {stats.currentStreak}
            <span className="font-sans text-sm font-bold">d</span>
            <Flame className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
          </p>
        </div>
        <div className="pop-card bg-[#8B5CF6] p-5 text-white">
          <p className="text-xs font-bold opacity-90">Tasks smashed</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums">
            {stats.totalCleared}
          </p>
        </div>
        <div className="pop-card bg-[#FF6B6B] p-5 text-[#1E1B4B]">
          <p className="text-xs font-bold opacity-85">XP &amp; badges</p>
          <p className="mt-1 font-mono text-3xl font-bold tabular-nums">
            {stats.totalCleared * 50}
            <span className="ml-1 font-sans text-sm font-bold">XP</span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] font-bold opacity-80">
            {unlockedCount}/{ACHIEVEMENT_BADGES.length} badges
          </p>
        </div>
      </div>

      {/* 7-Day Momentum Bar Chart & Category Split */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="pop-card bg-white p-6 dark:bg-[#1D193A]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
              7-day momentum
            </h2>
            <span className="text-xs font-bold text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
              Best: {stats.longestStreak}d · {stats.minutesSavedTotal}m saved total
            </span>
          </div>
          <div className="mt-6 grid grid-cols-7 items-end gap-2">
            {last7.map((d) => {
              const barHeight = d.count > 0 ? Math.max(22, Math.round((d.count / maxDayCount) * 88)) : 10;
              return (
                <div
                  key={d.dayKey}
                  title={`${d.dayKey}: ${d.count} cleared (~${d.minutes}m saved)`}
                  className="flex flex-col items-center gap-2"
                >
                  <span className="font-mono text-xs font-bold tabular-nums text-[#1E1B4B] dark:text-[#FACC15]">
                    {d.count > 0 ? d.count : "–"}
                  </span>
                  <div className="flex h-[88px] w-full items-end justify-center">
                    <div
                      className={`w-full max-w-[36px] rounded-t-xl border-2 border-[#1E1B4B] transition-all duration-300 dark:border-[#4C4591] ${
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
                    className={`text-xs font-bold ${
                      d.isToday
                        ? "text-[#8B5CF6] dark:text-[#FACC15]"
                        : "text-[#1E1B4B]/65 dark:text-[#C4B5FD]"
                    }`}
                  >
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="pop-card bg-white p-6 dark:bg-[#1D193A]">
          <h2 className="font-display text-lg font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
            Cleared by category
          </h2>
          <div className="mt-4 space-y-3.5">
            {CATEGORY_ORDER.map((category) => {
              const count = stats.categoriesCleared[category] || 0;
              const pct = count > 0 ? Math.max(8, Math.round((count / maxCategoryCount) * 100)) : 0;
              const style = CATEGORY_POP_STYLES[category];
              return (
                <div key={category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#1E1B4B] dark:text-[#F5F3FF]">{category}</span>
                    <span className="font-mono tabular-nums text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
                      {count}
                    </span>
                  </div>
                  <div className="h-3.5 w-full overflow-hidden rounded-full border-2 border-[#1E1B4B] bg-[#FFFDF7] p-0.5 dark:border-[#4C4591] dark:bg-[#131126]">
                    {pct > 0 && (
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${style.accentDot}`}
                        style={{ width: `${pct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Achievement Badges */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
              XP Achievement Badges
            </h2>
            <p className="text-xs font-medium text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
              Earn milestones automatically as you smash tasks and keep your streak alive.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter badges"
            className="flex items-center gap-2"
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "unlocked", label: "Unlocked" },
                { id: "locked", label: "In progress" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={badgeFilter === tab.id}
                onClick={() => setBadgeFilter(tab.id)}
                className={`cursor-pointer whitespace-nowrap rounded-full border-2 border-[#1E1B4B] px-3.5 py-1.5 text-xs font-bold transition-all active:translate-x-[1px] active:translate-y-[1px] dark:border-[#4C4591] ${
                  badgeFilter === tab.id
                    ? "bg-[#FACC15] text-[#1E1B4B] shadow-[3px_3px_0px_#1E1B4B] dark:shadow-[3px_3px_0px_#070514]"
                    : "bg-white text-[#1E1B4B] dark:bg-[#1D193A] dark:text-[#DDD6FE]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredBadges.length === 0 ? (
          <div className="pop-card bg-white px-6 py-10 text-center text-sm font-semibold text-[#1E1B4B]/70 dark:bg-[#1D193A] dark:text-[#C4B5FD]">
            {badgeFilter === "unlocked"
              ? "Complete your first task to unlock your first badge."
              : "You have unlocked every single badge — legendary work!"}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBadges.map((badge) => {
              const unlockedAt = unlockedBadges[badge.id];
              const isUnlocked = Boolean(unlockedAt);
              const { current, target } = badge.progress(stats);
              const pct = Math.min(100, Math.round((current / target) * 100));

              return (
                <div
                  key={badge.id}
                  className={`pop-card p-5 transition-colors ${
                    isUnlocked
                      ? "bg-[#FACC15] text-[#1E1B4B]"
                      : "bg-white text-[#1E1B4B] dark:bg-[#1D193A] dark:text-[#F5F3FF]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#1E1B4B] dark:border-[#4C4591] ${
                        isUnlocked
                          ? "bg-white text-[#1E1B4B]"
                          : "bg-[#8B5CF6]/15 text-[#8B5CF6] dark:bg-[#131126] dark:text-[#C4B5FD]"
                      }`}
                    >
                      <BadgeIcon iconKey={badge.iconKey} className="h-5 w-5 stroke-[2.5]" />
                    </div>
                    <span
                      className={`rounded-full border-2 border-[#1E1B4B] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                        isUnlocked
                          ? "bg-[#10B981] text-[#1E1B4B]"
                          : "bg-[#FFFDF7] text-[#1E1B4B] dark:border-[#4C4591] dark:bg-[#131126] dark:text-[#DDD6FE]"
                      }`}
                    >
                      {isUnlocked ? "Earned" : `${current}/${target}`}
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-lg font-bold">
                    {badge.title}
                  </h3>
                  <p className={`mt-1 text-xs font-medium leading-relaxed ${isUnlocked ? "text-[#1E1B4B]/85" : "text-[#1E1B4B]/70 dark:text-[#C4B5FD]"}`}>
                    {badge.description}
                  </p>

                  <div className={`mt-3 border-t-2 border-dashed pt-3 ${isUnlocked ? "border-[#1E1B4B]/30" : "border-[#1E1B4B]/15 dark:border-[#4C4591]/50"}`}>
                    {isUnlocked ? (
                      <p className="text-xs font-bold">
                        {badge.milestoneLabel} · {formatShortDate(unlockedAt)}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold opacity-80">
                          <span>{badge.milestoneLabel}</span>
                          <span className="font-mono tabular-nums">{pct}%</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full border-2 border-[#1E1B4B] bg-[#FFFDF7] dark:border-[#4C4591] dark:bg-[#131126]">
                          <div
                            className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Completed Tasks History */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
            Completed log
          </h2>
          {completedTasks.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#1E1B4B]/60 dark:text-[#C4B5FD]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search wins..."
                aria-label="Search completed tasks"
                className="w-full rounded-2xl border-2 border-[#1E1B4B] bg-white py-2 pr-3 pl-10 text-sm font-medium text-[#1E1B4B] placeholder-[#1E1B4B]/45 focus:border-[#8B5CF6] focus:outline-none dark:border-[#4C4591] dark:bg-[#1D193A] dark:text-[#F5F3FF] dark:focus:border-[#FACC15]"
              />
            </div>
          )}
        </div>

        {completedTasks.length === 0 ? (
          <div className="pop-card bg-white px-6 py-12 text-center dark:bg-[#1D193A]">
            <h3 className="font-display text-xl font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
              No wins logged yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm font-medium text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
              Tap &ldquo;Smash It · I Did It&rdquo; on any Execution Kit to record your first win, start a streak, and earn your first XP badge.
            </p>
            <button
              type="button"
              onClick={onGoToWorkspace}
              className="pop-btn-sm mt-5 cursor-pointer rounded-2xl bg-[#10B981] px-5 py-2.5 text-xs font-bold text-[#1E1B4B]"
            >
              Finish your first task
            </button>
          </div>
        ) : filteredWins.length === 0 ? (
          <div className="pop-card bg-white px-6 py-10 text-center text-sm font-semibold text-[#1E1B4B]/70 dark:bg-[#1D193A] dark:text-[#C4B5FD]">
            No completed tasks match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="pop-card overflow-x-auto bg-white dark:bg-[#1D193A]">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-[#1E1B4B] bg-[#FFFDF7] text-xs font-bold text-[#1E1B4B] dark:border-[#4C4591] dark:bg-[#131126] dark:text-[#FACC15]">
                <tr>
                  <th className="px-5 py-3.5">Task</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5 text-right">Saved</th>
                  <th className="px-5 py-3.5 text-right">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#1E1B4B]/10 dark:divide-[#4C4591]/30">
                {filteredWins.map((win) => (
                  <tr
                    key={win.id}
                    className="transition-colors hover:bg-[#FACC15]/10"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
                        {win.task_title}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs font-medium text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                        {win.used_timer ? "Used 3-min timer" : "No timer"}
                        {win.used_shrink ? " · Shrunk step" : ""}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-semibold text-[#1E1B4B] dark:text-[#DDD6FE]">
                      {win.category}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-bold whitespace-nowrap tabular-nums text-[#047857] dark:text-[#34D399]">
                      ~{getTaskMinutesSaved(win)}m
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-medium whitespace-nowrap tabular-nums text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
                      {formatShortDate(win.completed_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
