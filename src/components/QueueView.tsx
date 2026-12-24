import { useState } from "react";
import { ArrowRight, Pin, Search, Shuffle, Trash2 } from "lucide-react";
import type { ExecutionKit, TaskCategory } from "../types";
import { CATEGORY_POP_STYLES, getToneLabel } from "../lib/popTheme";

interface QueueViewProps {
  kits: ExecutionKit[];
  activeKitId: string | null;
  onOpenKit: (kitId: string) => void;
  onTogglePin: (kitId: string) => void;
  onDelete: (kitId: string) => void;
  onSpinRoulette: () => void;
  onGoToWorkspace: () => void;
}

const CATEGORIES: Array<"All" | TaskCategory> = [
  "All",
  "Message",
  "Phone Call",
  "Admin/Errand",
  "Personal",
];

export function QueueView({
  kits,
  activeKitId,
  onOpenKit,
  onTogglePin,
  onDelete,
  onSpinRoulette,
  onGoToWorkspace,
}: QueueViewProps) {
  const [filter, setFilter] = useState<"All" | TaskCategory>("All");
  const [query, setQuery] = useState("");

  const filtered = kits
    .filter((k) => {
      if (filter !== "All" && k.category !== filter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          k.task_title.toLowerCase().includes(q) ||
          k.original_task.toLowerCase().includes(q) ||
          k.micro_step.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1E1B4B] sm:text-4xl dark:text-[#F5F3FF]">
            Active Queue
          </h1>
          <p className="mt-1 text-sm font-medium text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
            Pick up any saved Execution Kit right where you left off.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {kits.length >= 2 && (
            <button
              type="button"
              onClick={onSpinRoulette}
              className="pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#FACC15] px-4 py-2 text-xs font-bold text-[#1E1B4B]"
            >
              <Shuffle className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Spin for 1 easy task</span>
            </button>
          )}
          <button
            type="button"
            onClick={onGoToWorkspace}
            className="pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#8B5CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#7C3AED]"
          >
            <span>Add another task</span>
            <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter queue by category"
          className="flex flex-wrap items-center gap-2"
        >
          {CATEGORIES.map((cat) => {
            const active = filter === cat;
            const style = cat === "All" ? null : CATEGORY_POP_STYLES[cat];
            return (
              <button
                key={cat}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setFilter(cat)}
                className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full border-2 border-[#1E1B4B] px-3.5 py-1.5 text-xs font-bold transition-all active:translate-x-[1px] active:translate-y-[1px] dark:border-[#4C4591] ${
                  active
                    ? style
                      ? `${style.badgeBg} shadow-[3px_3px_0px_#1E1B4B] dark:shadow-[3px_3px_0px_#070514]`
                      : "bg-[#1E1B4B] text-white shadow-[3px_3px_0px_#8B5CF6] dark:bg-[#FACC15] dark:text-[#1E1B4B]"
                    : "bg-white text-[#1E1B4B] hover:bg-[#FACC15]/25 dark:bg-[#1D193A] dark:text-[#DDD6FE]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#1E1B4B]/60 dark:text-[#C4B5FD]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search queue..."
            aria-label="Search active queue"
            className="w-full rounded-2xl border-2 border-[#1E1B4B] bg-white py-2 pr-3 pl-10 text-sm font-medium text-[#1E1B4B] placeholder-[#1E1B4B]/45 focus:border-[#8B5CF6] focus:outline-none dark:border-[#4C4591] dark:bg-[#1D193A] dark:text-[#F5F3FF] dark:placeholder-[#A78BFA]/55 dark:focus:border-[#FACC15]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="pop-card bg-white px-6 py-12 text-center dark:bg-[#1D193A]">
          <h2 className="font-display text-xl font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
            {kits.length === 0 ? "Your queue is completely clear!" : "No tasks match that filter"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm font-medium text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
            {kits.length === 0
              ? "Brain dump a nagging errand or awkward reply in your Workspace to build your next Execution Kit."
              : "Try clearing your search or switching back to All categories."}
          </p>
          <button
            type="button"
            onClick={kits.length === 0 ? onGoToWorkspace : () => { setFilter("All"); setQuery(""); }}
            className="pop-btn-sm mt-5 inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-[#8B5CF6] px-5 py-2.5 text-xs font-bold text-white"
          >
            {kits.length === 0 ? "Go to Workspace" : "Reset filters"}
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((kit) => {
            const isCurrent = kit.id === activeKitId;
            const style = CATEGORY_POP_STYLES[kit.category] ?? CATEGORY_POP_STYLES["Admin/Errand"];
            return (
              <div
                key={kit.id}
                className="pop-card overflow-hidden bg-white dark:bg-[#1D193A]"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:flex-nowrap">
                  <button
                    type="button"
                    onClick={() => onOpenKit(kit.id)}
                    className="flex min-w-0 flex-1 cursor-pointer items-start gap-3.5 text-left"
                  >
                    <span
                      className={`mt-1 h-4 w-4 shrink-0 rounded-md border-2 border-[#1E1B4B] ${style.accentDot}`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                        <span>{kit.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Tone: {getToneLabel(kit.selected_tone)}</span>
                        {kit.pinned && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#8B5CF6] dark:text-[#FACC15]">Pinned</span>
                          </>
                        )}
                        {isCurrent && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#047857] dark:text-[#34D399]">Active now</span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 truncate font-display text-lg font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
                        {kit.task_title}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-medium text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
                        {kit.micro_step}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenKit(kit.id)}
                      className={`pop-btn-sm cursor-pointer rounded-2xl px-3.5 py-2 text-xs font-bold ${style.badgeBg}`}
                    >
                      Open kit
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePin(kit.id)}
                      aria-label={kit.pinned ? "Unpin task" : "Pin task"}
                      className={`pop-btn-sm flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl ${
                        kit.pinned ? "bg-[#FACC15] text-[#1E1B4B]" : "bg-white text-[#1E1B4B] dark:bg-[#131126] dark:text-[#F5F3FF]"
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5 stroke-[2.5]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(kit.id)}
                      aria-label="Remove task"
                      className="pop-btn-sm flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-white text-[#1E1B4B] hover:bg-[#FF6B6B] dark:bg-[#131126] dark:text-[#F5F3FF]"
                    >
                      <Trash2 className="h-3.5 w-3.5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
