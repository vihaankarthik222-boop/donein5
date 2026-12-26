import { useEffect, useRef, useState } from "react";
import { ArrowRight, Shuffle, X } from "lucide-react";
import type { ExecutionKit } from "../types";
import { getKitMinutes, pickEasiestKit } from "../lib/badges";
import { CATEGORY_POP_STYLES } from "../lib/popTheme";

interface DecisionRouletteModalProps {
  open: boolean;
  kits: ExecutionKit[];
  onClose: () => void;
  onStartKit: (kitId: string, autoStartTimer: boolean) => void;
}

export function DecisionRouletteModal({
  open,
  kits,
  onClose,
  onStartKit,
}: DecisionRouletteModalProps) {
  const [spinning, setSpinning] = useState(false);
  const [displayKit, setDisplayKit] = useState<ExecutionKit | null>(null);
  const [chosenKit, setChosenKit] = useState<ExecutionKit | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  const clearSpinTimer = () => {
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
    }
  };

  const runSpin = (excludeId?: string) => {
    if (kits.length === 0) return;
    clearSpinTimer();
    setSpinning(true);
    setChosenKit(null);

    const winner = pickEasiestKit(kits, excludeId);
    let tick = 0;
    const totalTicks = 9;

    const step = () => {
      tick += 1;
      if (tick < totalTicks) {
        const randomPreview = kits[tick % kits.length];
        setDisplayKit(randomPreview);
        spinTimerRef.current = window.setTimeout(step, 55 + tick * 18);
      } else {
        spinTimerRef.current = null;
        setDisplayKit(winner);
        setChosenKit(winner);
        setSpinning(false);
      }
    };

    step();
  };

  useEffect(() => {
    if (!open) {
      clearSpinTimer();
      setSpinning(false);
      setChosenKit(null);
      setDisplayKit(null);
      return;
    }
    runSpin();
    return () => {
      clearSpinTimer();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !displayKit) return null;

  const estMins = getKitMinutes(displayKit);
  const catStyle = CATEGORY_POP_STYLES[displayKit.category] ?? CATEGORY_POP_STYLES["Admin/Errand"];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="roulette-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 bg-[#131126]/85 backdrop-blur-[4px]"
        onClick={onClose}
      />

      <div className="animate-done-pop pop-card relative w-full max-w-lg bg-[#FFFDF7] p-6 sm:p-8 dark:bg-[#1D193A]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Decision Roulette"
          className="pop-btn-sm absolute top-4 right-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-white text-[#1E1B4B] hover:bg-[#FF6B6B] dark:bg-[#131126] dark:text-[#F5F3FF]"
        >
          <X className="h-4 w-4 stroke-[2.5]" />
        </button>

        <span className="inline-block rounded-full border-2 border-[#1E1B4B] bg-[#FACC15] px-3 py-0.5 text-xs font-bold text-[#1E1B4B]">
          {spinning ? "Spinning..." : "Decision Roulette"}
        </span>

        <h2
          id="roulette-title"
          className="mt-3 font-display text-2xl font-bold tracking-tight text-[#1E1B4B] sm:text-3xl dark:text-[#F5F3FF]"
        >
          {spinning
            ? "Scanning your queue..."
            : "Ignore everything else. Just do this one."}
        </h2>

        <div
          className={`mt-6 rounded-3xl border-2 border-[#1E1B4B] p-5 transition-all duration-150 dark:border-[#4C4591] ${
            spinning
              ? "bg-white opacity-80 dark:bg-[#131126]"
              : `${catStyle.bandBg} ${catStyle.bandText} shadow-[4px_4px_0px_#1E1B4B] dark:shadow-[4px_4px_0px_#070514]`
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold opacity-90">
            <span>{displayKit.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">~{estMins}m saved</span>
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold">
            {displayKit.task_title}
          </p>
          {!spinning && (
            <p className="mt-2 text-sm font-medium leading-relaxed opacity-90">
              First step: {displayKit.micro_step}
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={spinning || kits.length < 2}
            onClick={() => runSpin(chosenKit?.id)}
            className="pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-2xl bg-[#FACC15] px-4 py-2.5 text-xs font-bold text-[#1E1B4B] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Shuffle className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Spin again</span>
          </button>

          <button
            type="button"
            disabled={spinning || !chosenKit}
            onClick={() => chosenKit && onStartKit(chosenKit.id, true)}
            className="pop-btn inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-[#10B981] px-5 py-2.5 text-sm font-bold text-[#1E1B4B] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>Do this one now</span>
            <ArrowRight className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      </div>
    </div>
  );
}
