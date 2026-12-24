import { Moon, Settings, Sun } from "lucide-react";
import type { AppView, ThemeMode } from "../types";

interface HeaderProps {
  view: AppView;
  onSelectView: (view: AppView) => void;
  queueCount: number;
  winsCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onNewTask: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: "workspace", label: "Workspace" },
  { id: "queue", label: "Queue" },
  { id: "wins", label: "Wins" },
  { id: "how", label: "How it works" },
];

export function Header({
  view,
  onSelectView,
  queueCount,
  winsCount,
  theme,
  onToggleTheme,
  onOpenSettings,
  onNewTask,
}: HeaderProps) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b-2 border-[#1E1B4B] bg-[#FFFDF7]/95 backdrop-blur-sm dark:border-[#4C4591] dark:bg-[#131126]/95">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-4 px-5 sm:px-6 lg:gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => onSelectView("workspace")}
            className="font-display shrink-0 cursor-pointer whitespace-nowrap text-2xl font-bold tracking-tight text-[#1E1B4B] transition-transform hover:-translate-y-0.5 dark:text-[#FACC15]"
          >
            DoneIn5
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 md:flex lg:gap-8"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = view === item.id;
              const count =
                item.id === "queue" && queueCount > 0
                  ? queueCount
                  : item.id === "wins" && winsCount > 0
                    ? winsCount
                    : null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  className={`relative shrink-0 cursor-pointer whitespace-nowrap py-1 text-sm font-bold transition-colors ${
                    isActive
                      ? "text-[#1E1B4B] dark:text-[#FACC15]"
                      : "text-[#1E1B4B]/65 hover:text-[#1E1B4B] dark:text-[#DDD6FE]/75 dark:hover:text-[#F5F3FF]"
                  }`}
                >
                  <span>{item.label}</span>
                  {count !== null && (
                    <span className="ml-1.5 font-mono text-xs tabular-nums opacity-80">
                      {count}
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 -bottom-[20px] left-0 h-1 rounded-t-full bg-[#8B5CF6] dark:bg-[#FACC15]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme toggle, Settings, and primary action */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="pop-btn-sm flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#FACC15] text-[#1E1B4B] dark:bg-[#241F4A] dark:text-[#FACC15]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4 stroke-[2.5]" /> : <Moon className="h-4 w-4 stroke-[2.5]" />}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Workspace settings"
              title="Settings"
              className="pop-btn-sm flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white text-[#1E1B4B] dark:bg-[#241F4A] dark:text-[#F5F3FF]"
            >
              <Settings className="h-4 w-4 stroke-[2.5]" />
            </button>

            <button
              type="button"
              onClick={onNewTask}
              className="pop-btn-sm shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#7C3AED]"
            >
              New task
            </button>
          </div>
        </div>
      </header>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center justify-between border-b-2 border-[#1E1B4B] bg-[#FFFDF7] px-3 py-1.5 md:hidden dark:border-[#4C4591] dark:bg-[#1B1736]"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors ${
                isActive
                  ? "border-2 border-[#1E1B4B] bg-[#FACC15] text-[#1E1B4B] dark:border-[#4C4591]"
                  : "text-[#1E1B4B]/70 dark:text-[#DDD6FE]/75"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </>
  );
}
