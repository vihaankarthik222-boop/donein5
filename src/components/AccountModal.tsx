import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Cloud, CloudOff, Loader2, LogOut, RefreshCw, X } from "lucide-react";
import type { AuthUserProfile, SyncStatus } from "../types";

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  user: AuthUserProfile | null;
  isConfigured: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  authBusy: boolean;
  authError: string | null;
  onClearError: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  queueCount: number;
  winsCount: number;
  streak: number;
}

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AccountModal({
  open,
  onClose,
  user,
  isConfigured,
  syncStatus,
  lastSyncedAt,
  authBusy,
  authError,
  onClearError,
  onSignInGoogle,
  onSignOut,
  onSyncNow,
  queueCount,
  winsCount,
  streak,
}: AccountModalProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const xp = winsCount * 50;
  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#131126]/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="pop-card w-full max-w-md overflow-hidden bg-[#FFFDF7] dark:bg-[#1D193A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header band */}
        <div
          className={`flex items-center justify-between border-b-2 border-[#1E1B4B] px-6 py-4 dark:border-[#4C4591] ${
            user ? "bg-[#10B981] text-[#1E1B4B]" : "bg-[#FACC15] text-[#1E1B4B]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {user ? (
              <Cloud className="h-5 w-5 stroke-[2.5]" />
            ) : (
              <CloudOff className="h-5 w-5 stroke-[2.5]" />
            )}
            <h2 id="account-modal-title" className="font-display text-xl font-bold">
              {user ? "Cloud Sync Active" : "Guest Mode (Local)"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border-2 border-[#1E1B4B] bg-white text-[#1E1B4B] transition-transform active:translate-y-0.5"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border-2 border-[#1E1B4B] bg-[#FF6B6B]/20 px-3.5 py-2.5 text-xs font-bold text-[#1E1B4B] dark:border-[#4C4591] dark:text-[#FCA5A5]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 stroke-[2.5]" />
              <div className="min-w-0 flex-1">
                <p>{authError}</p>
              </div>
              <button
                type="button"
                onClick={onClearError}
                aria-label="Dismiss error"
                className="cursor-pointer opacity-75 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            </div>
          )}

          {user ? (
            <>
              {/* Signed-in profile card */}
              <div className="flex items-center gap-3.5 rounded-2xl border-2 border-[#1E1B4B] bg-white p-4 dark:border-[#4C4591] dark:bg-[#131126]">
                {user.photoURL && !imgFailed ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-12 w-12 shrink-0 rounded-full border-2 border-[#1E1B4B] object-cover dark:border-[#4C4591]"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#1E1B4B] bg-[#8B5CF6] font-display text-base font-bold text-white">
                    {getInitials(user.displayName)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-base font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
                    {user.displayName}
                  </p>
                  {user.email && (
                    <p className="truncate text-xs font-medium text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
                      {user.email}
                    </p>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-full border-2 border-[#1E1B4B] px-2.5 py-0.5 text-[11px] font-bold ${
                    syncStatus === "synced"
                      ? "bg-[#10B981] text-[#1E1B4B]"
                      : syncStatus === "syncing"
                        ? "bg-[#FACC15] text-[#1E1B4B]"
                        : "bg-[#FF6B6B] text-[#1E1B4B]"
                  }`}
                >
                  {syncStatus === "synced"
                    ? "Synced ☁️"
                    : syncStatus === "syncing"
                      ? "Syncing..."
                      : "Paused"}
                </span>
              </div>

              {/* Quick synced stats */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border-2 border-[#1E1B4B] bg-white p-3 text-center dark:border-[#4C4591] dark:bg-[#131126]">
                  <p className="font-mono text-lg font-bold tabular-nums text-[#1E1B4B] dark:text-[#F5F3FF]">
                    {queueCount}
                  </p>
                  <p className="text-[11px] font-bold text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                    Active
                  </p>
                </div>
                <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#FACC15] p-3 text-center text-[#1E1B4B] dark:border-[#4C4591]">
                  <p className="font-mono text-lg font-bold tabular-nums">{xp}</p>
                  <p className="text-[11px] font-bold">XP</p>
                </div>
                <div className="rounded-2xl border-2 border-[#1E1B4B] bg-white p-3 text-center dark:border-[#4C4591] dark:bg-[#131126]">
                  <p className="font-mono text-lg font-bold tabular-nums text-[#1E1B4B] dark:text-[#F5F3FF]">
                    {streak}d
                  </p>
                  <p className="text-[11px] font-bold text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                    Streak
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs font-semibold text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.5] text-[#10B981]" />
                  {formattedTime ? `Last synced at ${formattedTime}` : "Auto-syncing changes"}
                </span>
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={syncStatus === "syncing"}
                  className="inline-flex cursor-pointer items-center gap-1 font-bold text-[#8B5CF6] hover:underline disabled:opacity-50 dark:text-[#FACC15]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 stroke-[2.5] ${syncStatus === "syncing" ? "animate-spin" : ""}`} />
                  <span>Sync now</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                disabled={authBusy}
                className="pop-btn flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-bold text-[#1E1B4B] disabled:opacity-60 dark:bg-[#131126] dark:text-[#F5F3FF]"
              >
                <LogOut className="h-4 w-4 stroke-[2.5]" />
                <span>Sign Out (keep local copy)</span>
              </button>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-sm font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
                  Your work is saved automatically in this browser.
                </p>
                <p className="text-xs font-medium leading-relaxed text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
                  Sign in with Google anytime to back up your tasks, +{winsCount * 50} XP, streaks, and badges across all your devices. Your current Guest progress merges automatically so you never lose a single win.
                </p>
              </div>

              {isConfigured ? (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={authBusy}
                  className="pop-btn flex w-full cursor-pointer items-center justify-center gap-3 rounded-2xl bg-white px-5 py-3.5 text-sm font-bold text-[#1E1B4B] hover:bg-[#FFFDF7] disabled:opacity-60"
                >
                  {authBusy ? (
                    <Loader2 className="h-5 w-5 animate-spin stroke-[2.5]" />
                  ) : (
                    <GoogleIcon />
                  )}
                  <span>{authBusy ? "Connecting to Google..." : "Continue with Google"}</span>
                </button>
              ) : (
                <div className="space-y-3 rounded-2xl border-2 border-[#1E1B4B] bg-white p-4 dark:border-[#4C4591] dark:bg-[#131126]">
                  <p className="text-xs font-bold text-[#1E1B4B] dark:text-[#FACC15]">
                    Cloud Sync not configured yet — running safely in Guest Mode
                  </p>
                  <p className="text-xs font-medium leading-relaxed text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
                    To turn on free Google Sign-In &amp; Cloud Sync, add these keys from your Firebase Web App to your <code className="rounded bg-[#FACC15]/30 px-1 py-0.5 font-mono text-[11px]">.env</code> or Vercel Environment Variables:
                  </p>
                  <ul className="space-y-1 font-mono text-[11px] font-semibold text-[#1E1B4B]/80 dark:text-[#C4B5FD]">
                    <li>VITE_FIREBASE_API_KEY</li>
                    <li>VITE_FIREBASE_AUTH_DOMAIN</li>
                    <li>VITE_FIREBASE_PROJECT_ID</li>
                    <li>VITE_FIREBASE_STORAGE_BUCKET</li>
                    <li>VITE_FIREBASE_MESSAGING_SENDER_ID</li>
                    <li>VITE_FIREBASE_APP_ID</li>
                  </ul>
                  <button
                    type="button"
                    disabled
                    className="flex w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-2xl border-2 border-[#1E1B4B]/30 bg-[#FFFDF7] px-5 py-3 text-sm font-bold text-[#1E1B4B]/45 dark:border-[#4C4591]/50 dark:bg-[#1D193A] dark:text-[#C4B5FD]/50"
                  >
                    <GoogleIcon />
                    <span>Continue with Google</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full cursor-pointer text-center text-xs font-bold text-[#1E1B4B]/65 hover:text-[#1E1B4B] dark:text-[#C4B5FD] dark:hover:text-[#F5F3FF]"
              >
                Keep using Guest Mode
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
