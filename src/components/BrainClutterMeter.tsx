import { Receipt, Shuffle } from "lucide-react";
import type { BrainClutterState } from "../lib/badges";

interface BrainClutterMeterProps {
  clutter: BrainClutterState;
  queueCount: number;
  clearedToday: number;
  onSpinRoulette: () => void;
  onOpenReceipt: () => void;
}

export function BrainClutterMeter({
  clutter,
  queueCount,
  clearedToday,
  onSpinRoulette,
  onOpenReceipt,
}: BrainClutterMeterProps) {
  const barColor =
    clutter.tone === "clear" || clutter.tone === "light"
      ? "bg-[#10B981]"
      : clutter.tone === "busy"
        ? "bg-[#FACC15]"
        : "bg-[#FF6B6B]";

  const statusTagBg =
    clutter.tone === "clear" || clutter.tone === "light"
      ? "text-[#047857] dark:text-[#34D399]"
      : clutter.tone === "busy"
        ? "text-[#92400E] dark:text-[#FACC15]"
        : "text-[#BE123C] dark:text-[#FF6B6B]";

  const isQueueClearedToday = queueCount === 0 && clearedToday > 0;

  return (
    <section
      aria-label="Brain clutter meter"
      className="pop-card bg-white px-5 py-4 sm:px-6 dark:bg-[#1D193A]"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-[220px] flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-bold text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
                Brain clutter
              </span>
              <span className={`font-display text-base font-bold ${statusTagBg}`}>
                {clutter.label}
              </span>
            </div>
            <p className="text-xs font-semibold text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
              <span className="font-mono font-bold tabular-nums text-[#1E1B4B] dark:text-[#FACC15]">
                {clutter.percent}%
              </span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              {queueCount === 0
                ? "Nothing weighing on you"
                : `${queueCount} ${queueCount === 1 ? "task" : "tasks"} · ~${clutter.queuedMinutes}m drag`}
            </p>
          </div>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clutter.percent}
            aria-label={`Brain clutter level: ${clutter.percent}% (${clutter.label})`}
            className="mt-2.5 h-4 w-full overflow-hidden rounded-full border-2 border-[#1E1B4B] bg-[#FFFDF7] p-0.5 dark:border-[#4C4591] dark:bg-[#131126]"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${barColor}`}
              style={{ width: `${Math.max(clutter.percent === 0 ? 5 : clutter.percent, 5)}%` }}
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {queueCount >= 2 && (
            <button
              type="button"
              onClick={onSpinRoulette}
              className="pop-btn-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#FACC15] px-3.5 py-2 text-xs font-bold text-[#1E1B4B]"
            >
              <Shuffle className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Spin for 1 easy task</span>
            </button>
          )}

          {clearedToday > 0 && (
            <button
              type="button"
              onClick={onOpenReceipt}
              className={`pop-btn-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl px-3.5 py-2 text-xs font-bold ${
                isQueueClearedToday
                  ? "bg-[#10B981] text-[#1E1B4B]"
                  : "bg-white text-[#1E1B4B] dark:bg-[#2A2454] dark:text-[#F5F3FF]"
              }`}
            >
              <Receipt className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>{isQueueClearedToday ? "View cleared receipt" : "Daily receipt"}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
