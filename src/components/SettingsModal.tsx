import { useEffect, useState } from "react";
import { Download, Moon, RotateCcw, Sun, Volume2, VolumeX, X } from "lucide-react";
import type { ThemeMode } from "../types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  totalQueue: number;
  totalWins: number;
  onExportJson: () => void;
  onExportCsv: () => void;
  onResetWorkspace: () => void;
}

export function SettingsModal({
  open,
  onClose,
  theme,
  onSetTheme,
  soundEnabled,
  onToggleSound,
  totalQueue,
  totalWins,
  onExportJson,
  onExportCsv,
  onResetWorkspace,
}: SettingsModalProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmingReset(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 bg-[#131126]/75 backdrop-blur-[3px]"
        onClick={onClose}
      />

      <div className="animate-done-pop pop-card relative w-full max-w-md overflow-hidden bg-[#FFFDF7] dark:bg-[#1D193A]">
        <div className="flex items-center justify-between border-b-2 border-[#1E1B4B] bg-[#8B5CF6] px-6 py-4 text-white dark:border-[#4C4591]">
          <h2 id="settings-title" className="font-display text-lg font-bold">
            Workspace settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="pop-btn-sm flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-white text-[#1E1B4B] hover:bg-[#FF6B6B]"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        <div className="divide-y-2 divide-[#1E1B4B]/12 px-6 dark:divide-[#4C4591]/35">
          {/* Appearance */}
          <div className="flex items-center justify-between gap-4 py-5">
            <div>
              <p className="text-sm font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">Appearance</p>
              <p className="text-xs font-medium text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                Saved automatically in this browser.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSetTheme("light")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#1E1B4B] px-3 py-1.5 text-xs font-bold transition-all dark:border-[#4C4591] ${
                  theme === "light"
                    ? "bg-[#FACC15] text-[#1E1B4B] shadow-[2px_2px_0px_#1E1B4B]"
                    : "bg-white text-[#1E1B4B] dark:bg-[#131126] dark:text-[#DDD6FE]"
                }`}
              >
                <Sun className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onSetTheme("dark")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#1E1B4B] px-3 py-1.5 text-xs font-bold transition-all dark:border-[#4C4591] ${
                  theme === "dark"
                    ? "bg-[#8B5CF6] text-white shadow-[2px_2px_0px_#070514]"
                    : "bg-white text-[#1E1B4B] dark:bg-[#131126] dark:text-[#DDD6FE]"
                }`}
              >
                <Moon className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          {/* Sounds */}
          <div className="flex items-center justify-between gap-4 py-5">
            <div>
              <p className="text-sm font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">Chime sounds</p>
              <p className="text-xs font-medium text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                Tone when the timer ends or you smash a task.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              className={`pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-1.5 text-xs font-bold ${
                soundEnabled
                  ? "bg-[#10B981] text-[#1E1B4B]"
                  : "bg-white text-[#1E1B4B] dark:bg-[#131126] dark:text-[#DDD6FE]"
              }`}
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5 stroke-[2.5]" /> : <VolumeX className="h-3.5 w-3.5 stroke-[2.5]" />}
              <span>{soundEnabled ? "On" : "Muted"}</span>
            </button>
          </div>

          {/* Export */}
          <div className="space-y-3 py-5">
            <div>
              <p className="text-sm font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">Export your data</p>
              <p className="text-xs font-medium text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                {totalQueue} queued · {totalWins} smashed wins stored locally.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onExportJson}
                className="pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-2xl bg-white px-3.5 py-2 text-xs font-bold text-[#1E1B4B] dark:bg-[#131126] dark:text-[#F5F3FF]"
              >
                <Download className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Export JSON backup</span>
              </button>
              <button
                type="button"
                onClick={onExportCsv}
                disabled={totalWins === 0}
                className="pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-2xl bg-[#FACC15] px-3.5 py-2 text-xs font-bold text-[#1E1B4B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Export Wins CSV</span>
              </button>
            </div>
          </div>

          {/* Reset */}
          <div className="py-5">
            {!confirmingReset ? (
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
                    Reset workspace
                  </p>
                  <p className="text-xs font-medium text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                    Clears your queue, wins, streak, and XP badges.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  className="pop-btn-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl bg-[#FF6B6B] px-3.5 py-1.5 text-xs font-bold text-[#1E1B4B]"
                >
                  <RotateCcw className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>Reset</span>
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#FF6B6B]/25 p-4 dark:border-[#FF6B6B]">
                <p className="text-xs font-bold text-[#1E1B4B] dark:text-[#FFD6D6]">
                  This permanently removes your local queue, wins, streak history, and earned XP badges from this browser.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetWorkspace();
                      setConfirmingReset(false);
                      onClose();
                    }}
                    className="pop-btn-sm cursor-pointer rounded-xl bg-[#FF6B6B] px-3.5 py-1.5 text-xs font-bold text-[#1E1B4B]"
                  >
                    Yes, clear everything
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="pop-btn-sm cursor-pointer rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E1B4B] dark:bg-[#131126] dark:text-[#F5F3FF]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
