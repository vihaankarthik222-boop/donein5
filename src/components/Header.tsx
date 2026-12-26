import { useEffect, useState } from "react";
import { Cloud, Moon, Settings, Sun } from "lucide-react";
import type { AppView, AuthUserProfile, SyncStatus, ThemeMode } from "../types";

interface HeaderProps {
  view: AppView;
  onSelectView: (view: AppView) => void;
  queueCount: number;
  winsCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onNewTask: () => void;
  user: AuthUserProfile | null;
  syncStatus: SyncStatus;
  onOpenAccount: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: "workspace", label: "Workspace" },
  { id: "queue", label: "Queue" },
  { id: "wins", label: "Wins" },
  { id: "how", label: "How it works" },
];

function getFirstName(displayName: string): string {
  const first = displayName.trim().split(/\s+/)[0];
  return first ? first.slice(0, 14) : "Account";
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Header({
  view,
  onSelectView,
  queueCount,
  winsCount,
  theme,
  onToggleTheme,
  onOpenSettings,
  onNewTask,
  user,
  syncStatus,
  onOpenAccount,
}: HeaderProps) {
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b-2 border-[#1E1B4B] bg-[#FFFDF7]/95 backdrop-blur-sm dark:border-[#4C4591] dark:bg-[#131126]/95">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6 lg:gap-6">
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
            className="hidden items-center gap-5 lg:flex lg:gap-7"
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

          {/* Zone 3: Account Pill, Theme toggle, Settings, and primary action */}
          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <button
                type="button"
                onClick={onOpenAccount}
                aria-label="Account and cloud sync settings"
                title={`${user.displayName} · ${syncStatus === "synced" ? "Synced" : syncStatus === "syncing" ? "Syncing..." : "Sync paused"}`}
                className="pop-btn-sm flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white py-1 pr-2.5 pl-1 text-xs font-bold text-[#1E1B4B] dark:bg-[#241F4A] dark:text-[#F5F3FF]"
              >
                {user.photoURL && !avatarError ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="h-6 w-6 rounded-full border border-[#1E1B4B] object-cover dark:border-[#4C4591]"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#1E1B4B] bg-[#8B5CF6] text-[10px] font-bold text-white">
                    {getInitials(user.displayName)}
                  </span>
                )}
                <span className="hidden max-w-[90px] truncate sm:inline">
                  {getFirstName(user.displayName)}
                </span>
                <span
                  className={`hidden items-center rounded-full border border-[#1E1B4B] px-1.5 py-0.5 text-[10px] font-bold text-[#1E1B4B] sm:inline-flex ${
                    syncStatus === "synced"
                      ? "bg-[#10B981]"
                      : syncStatus === "syncing"
                        ? "bg-[#FACC15]"
                        : "bg-[#FF6B6B]"
                  }`}
                >
                  {syncStatus === "synced"
                    ? "Synced ☁️"
                    : syncStatus === "syncing"
                      ? "Syncing"
                      : "Offline"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAccount}
                className="pop-btn-sm inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[#10B981] px-3 text-xs font-bold text-[#1E1B4B] hover:bg-[#34D399]"
              >
                <Cloud className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Sign In / Sync</span>
              </button>
            )}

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
              className="pop-btn-sm hidden shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#7C3AED] sm:inline-flex"
            >
              New task
            </button>
          </div>
        </div>
      </header>

      {/* Compact mobile & tablet navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center justify-between border-b-2 border-[#1E1B4B] bg-[#FFFDF7] px-3 py-1.5 lg:hidden dark:border-[#4C4591] dark:bg-[#1B1736]"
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
