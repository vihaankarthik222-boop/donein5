import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Copy,
  Loader2,
  Mail,
  MessageCircle,
  Minimize2,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Trash2,
  VolumeX,
  Waves,
} from "lucide-react";
import type { DraftTone, ExecutionKit, SoundscapeMode } from "../types";
import { getKitMinutes } from "../lib/badges";
import { playTimerChime } from "../lib/sound";
import { CATEGORY_POP_STYLES, TONE_POP_META } from "../lib/popTheme";

interface ExecutionKitCardProps {
  kit: ExecutionKit;
  soundEnabled: boolean;
  soundscapeMode: SoundscapeMode;
  soundscapeVolume: number;
  onSetSoundscape: (mode: SoundscapeMode) => void;
  onSetSoundscapeVolume: (volume: number) => void;
  autoStartTimerNonce?: number;
  isShrinking: boolean;
  shrinkError: string | null;
  isLoadingObjections: boolean;
  objectionsError: string | null;
  onToneChange: (kitId: string, tone: DraftTone) => void;
  onDraftEdit: (kitId: string, tone: DraftTone, text: string) => void;
  onToggleChecklist: (kitId: string, itemId: string) => void;
  onShrinkStep: (kit: ExecutionKit) => void;
  onGenerateObjections: (kit: ExecutionKit) => void;
  onTimerSync: (kitId: string, secondsLeft: number, completed?: boolean) => void;
  onTogglePin: (kitId: string) => void;
  onDelete: (kitId: string) => void;
  onComplete: (kit: ExecutionKit, usedTimer: boolean) => void;
  onDismissShrinkError: () => void;
}

const TONE_KEYS: DraftTone[] = ["polite", "direct", "firm"];
const INITIAL_TIMER_SECONDS = 180;

const CONFETTI_PARTICLES = [
  { tx: "-96px", ty: "-58px", rot: "-140deg", color: "#8B5CF6", shape: "rect" },
  { tx: "94px", ty: "-52px", rot: "160deg", color: "#FF6B6B", shape: "circle" },
  { tx: "-68px", ty: "-92px", rot: "220deg", color: "#10B981", shape: "square" },
  { tx: "72px", ty: "-88px", rot: "-200deg", color: "#FACC15", shape: "rect" },
  { tx: "-18px", ty: "-104px", rot: "180deg", color: "#FF6B6B", shape: "square" },
  { tx: "22px", ty: "-98px", rot: "-165deg", color: "#8B5CF6", shape: "circle" },
  { tx: "-108px", ty: "-10px", rot: "240deg", color: "#FACC15", shape: "rect" },
  { tx: "108px", ty: "-12px", rot: "-240deg", color: "#10B981", shape: "rect" },
  { tx: "-82px", ty: "26px", rot: "-120deg", color: "#10B981", shape: "circle" },
  { tx: "84px", ty: "24px", rot: "130deg", color: "#FACC15", shape: "square" },
  { tx: "-44px", ty: "-64px", rot: "95deg", color: "#FACC15", shape: "circle" },
  { tx: "48px", ty: "-66px", rot: "-110deg", color: "#8B5CF6", shape: "rect" },
  { tx: "-58px", ty: "-28px", rot: "260deg", color: "#FF6B6B", shape: "rect" },
  { tx: "60px", ty: "-30px", rot: "-250deg", color: "#10B981", shape: "square" },
  { tx: "0px", ty: "-112px", rot: "310deg", color: "#10B981", shape: "rect" },
  { tx: "-32px", ty: "32px", rot: "170deg", color: "#8B5CF6", shape: "square" },
  { tx: "36px", ty: "30px", rot: "-170deg", color: "#FF6B6B", shape: "circle" },
  { tx: "0px", ty: "-72px", rot: "145deg", color: "#FACC15", shape: "square" },
] as const;

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ExecutionKitCard({
  kit,
  soundEnabled,
  soundscapeMode,
  soundscapeVolume,
  onSetSoundscape,
  onSetSoundscapeVolume,
  autoStartTimerNonce = 0,
  isShrinking,
  shrinkError,
  isLoadingObjections,
  objectionsError,
  onToneChange,
  onDraftEdit,
  onToggleChecklist,
  onShrinkStep,
  onGenerateObjections,
  onTimerSync,
  onTogglePin,
  onDelete,
  onComplete,
  onDismissShrinkError,
}: ExecutionKitCardProps) {
  const [copied, setCopied] = useState(false);
  const [copiedObjectionIdx, setCopiedObjectionIdx] = useState<number | null>(null);
  const [pushbackOpen, setPushbackOpen] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(kit.timer_seconds_left ?? INITIAL_TIMER_SECONDS);
  const [hasUsedTimer, setHasUsedTimer] = useState(
    Boolean(kit.timer_completed) || (kit.timer_seconds_left ?? INITIAL_TIMER_SECONDS) < INITIAL_TIMER_SECONDS,
  );
  const [celebrating, setCelebrating] = useState(false);
  const celebrateTimerRef = useRef<number | null>(null);
  const secondsLeftRef = useRef<number>(secondsLeft);
  const onTimerSyncRef = useRef(onTimerSync);
  const timerCompletedRef = useRef(kit.timer_completed);

  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
  }, [secondsLeft]);

  useEffect(() => {
    onTimerSyncRef.current = onTimerSync;
  }, [onTimerSync]);

  useEffect(() => {
    timerCompletedRef.current = kit.timer_completed;
  }, [kit.timer_completed]);

  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current !== null) {
        window.clearTimeout(celebrateTimerRef.current);
      }
    };
  }, []);

  const catStyle = CATEGORY_POP_STYLES[kit.category] ?? CATEGORY_POP_STYLES["Admin/Errand"];

  useEffect(() => {
    const initial = kit.timer_seconds_left ?? INITIAL_TIMER_SECONDS;
    secondsLeftRef.current = initial;
    setTimerRunning(false);
    setSecondsLeft(initial);
    setHasUsedTimer(
      Boolean(kit.timer_completed) || initial < INITIAL_TIMER_SECONDS,
    );
    setCopied(false);
    setCopiedObjectionIdx(null);
    setPushbackOpen(false);
  }, [kit.id]);

  useEffect(() => {
    if (autoStartTimerNonce > 0) {
      if (secondsLeftRef.current === 0) {
        secondsLeftRef.current = INITIAL_TIMER_SECONDS;
        setSecondsLeft(INITIAL_TIMER_SECONDS);
      }
      setHasUsedTimer(true);
      setTimerRunning(true);
    }
  }, [autoStartTimerNonce]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      const next = secondsLeftRef.current - 1;
      if (next <= 0) {
        window.clearInterval(id);
        secondsLeftRef.current = 0;
        setSecondsLeft(0);
        setTimerRunning(false);
        if (soundEnabled) playTimerChime();
        onTimerSyncRef.current(kit.id, 0, true);
        return;
      }
      secondsLeftRef.current = next;
      setSecondsLeft(next);
      if (next % 5 === 0) {
        onTimerSyncRef.current(kit.id, next, timerCompletedRef.current);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, kit.id, soundEnabled]);

  const activeDraft =
    kit.drafts?.[kit.selected_tone] ??
    kit.drafts?.direct ??
    kit.drafts?.polite ??
    kit.drafts?.firm ??
    "";
  const progressPct = Math.round(((INITIAL_TIMER_SECONDS - secondsLeft) / INITIAL_TIMER_SECONDS) * 100);
  const completedChecks = kit.checklist.filter((c) => c.done).length;
  const estMinsSaved = getKitMinutes(kit);
  const objections = kit.objections ?? [];

  const handleToggleTimer = () => {
    const nextRunning = !timerRunning;
    if (secondsLeftRef.current === 0) {
      secondsLeftRef.current = INITIAL_TIMER_SECONDS;
      setSecondsLeft(INITIAL_TIMER_SECONDS);
      onTimerSyncRef.current(kit.id, INITIAL_TIMER_SECONDS, true);
    } else if (!nextRunning) {
      onTimerSyncRef.current(kit.id, secondsLeftRef.current, timerCompletedRef.current);
    }
    setHasUsedTimer(true);
    setTimerRunning(nextRunning);
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    secondsLeftRef.current = INITIAL_TIMER_SECONDS;
    setSecondsLeft(INITIAL_TIMER_SECONDS);
    onTimerSyncRef.current(kit.id, INITIAL_TIMER_SECONDS, timerCompletedRef.current);
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      document.body.removeChild(temp);
    }
  };

  const handleCopy = async () => {
    await copyText(activeDraft);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyObjection = async (reply: string, idx: number) => {
    await copyText(reply);
    setCopiedObjectionIdx(idx);
    window.setTimeout(() => setCopiedObjectionIdx((curr) => (curr === idx ? null : curr)), 1800);
  };

  const handleTogglePushback = () => {
    const next = !pushbackOpen;
    setPushbackOpen(next);
    if (next && objections.length === 0 && !isLoadingObjections) {
      onGenerateObjections(kit);
    }
  };

  const handleDoneClick = () => {
    if (celebrating) return;
    setTimerRunning(false);
    setCelebrating(true);
    if (celebrateTimerRef.current !== null) {
      window.clearTimeout(celebrateTimerRef.current);
    }
    celebrateTimerRef.current = window.setTimeout(() => {
      celebrateTimerRef.current = null;
      setCelebrating(false);
      onComplete(kit, hasUsedTimer || Boolean(kit.timer_completed));
    }, 520);
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(activeDraft)}`;
  const mailtoUrl = `mailto:?subject=${encodeURIComponent(kit.subject_line)}&body=${encodeURIComponent(activeDraft)}`;

  return (
    <article
      key={kit.id}
      className="animate-done-pop pop-card overflow-hidden bg-white dark:bg-[#1D193A]"
    >
      {/* Color-Coded Category Header Band */}
      <div
        className={`flex items-start justify-between gap-4 border-b-2 border-[#1E1B4B] px-6 py-5 dark:border-[#4C4591] ${catStyle.bandBg} ${catStyle.bandText}`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold opacity-90">
            <span>{kit.category}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeTime(kit.created_at)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">~{estMinsSaved}m stress saved</span>
            {kit.pinned && (
              <>
                <span aria-hidden="true">·</span>
                <span className="underline">Pinned</span>
              </>
            )}
          </div>
          <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight">
            {kit.task_title}
          </h2>
          <p className="mt-1 line-clamp-2 text-xs font-medium opacity-85">
            From: &ldquo;{kit.original_task}&rdquo;
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onTogglePin(kit.id)}
            aria-label={kit.pinned ? "Unpin task" : "Pin task to top"}
            title={kit.pinned ? "Unpin" : "Pin to top"}
            className={`pop-btn-sm flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl ${
              kit.pinned
                ? "bg-[#FACC15] text-[#1E1B4B]"
                : "bg-white text-[#1E1B4B]"
            }`}
          >
            <Pin className="h-4 w-4 stroke-[2.5]" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(kit.id)}
            aria-label="Remove task from queue"
            title="Remove task"
            className="pop-btn-sm flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-white text-[#1E1B4B] hover:bg-[#FF6B6B]"
          >
            <Trash2 className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* Micro-Step Starter */}
      <div className="border-b-2 border-[#1E1B4B] bg-[#FACC15]/18 px-6 py-5 dark:border-[#4C4591] dark:bg-[#FACC15]/10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#1E1B4B] dark:text-[#FACC15]">
              {kit.step_history.length > 0
                ? `Smaller ${kit.step_history.length >= 2 ? "10-second" : "15-second"} starting move`
                : "First 30-second power move"}
            </p>
            <p className="mt-1.5 text-[15px] font-semibold leading-relaxed text-[#1E1B4B] dark:text-[#F5F3FF]">
              {kit.micro_step}
            </p>
            {kit.step_history.length > 0 && (
              <p className="mt-1.5 text-xs font-medium text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
                Shrunk {kit.step_history.length}x from: {kit.step_history[0]}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onShrinkStep(kit)}
            disabled={isShrinking || kit.step_history.length >= 3}
            className="pop-btn-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#FACC15] px-3.5 py-2 text-xs font-bold text-[#1E1B4B] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isShrinking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />
            ) : (
              <Minimize2 className="h-3.5 w-3.5 stroke-[2.5]" />
            )}
            <span>{kit.step_history.length >= 3 ? "Tiny enough" : "Shrink it"}</span>
          </button>
        </div>

        {shrinkError && (
          <div className="mt-3 flex items-center justify-between gap-2 text-xs font-bold text-[#BE123C] dark:text-[#FF6B6B]">
            <span>{shrinkError}</span>
            <button
              type="button"
              onClick={onDismissShrinkError}
              className="shrink-0 cursor-pointer underline"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Ready-to-Send Message Drafts with Colorful Tone Pill Toggles */}
      <div className="border-b-2 border-[#1E1B4B] px-6 py-5 dark:border-[#4C4591]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
              Ready-to-send draft
            </h3>
            <p className="text-xs font-medium text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
              Subject: {kit.subject_line}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Draft tone"
            className="flex flex-wrap items-center gap-2"
          >
            {TONE_KEYS.map((tone) => {
              const active = kit.selected_tone === tone;
              const meta = TONE_POP_META[tone];
              return (
                <button
                  key={tone}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => onToneChange(kit.id, tone)}
                  className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full border-2 border-[#1E1B4B] px-3.5 py-1.5 text-xs font-bold transition-all duration-150 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#4C4591] ${
                    active
                      ? `${meta.activeBg} ${meta.activeText} shadow-[3px_3px_0px_#1E1B4B] dark:shadow-[3px_3px_0px_#070514]`
                      : `bg-white text-[#1E1B4B] ${meta.idleHover} dark:bg-[#131126] dark:text-[#DDD6FE]`
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        <textarea
          aria-label={`${TONE_POP_META[kit.selected_tone].label} message draft`}
          value={activeDraft}
          onChange={(e) => onDraftEdit(kit.id, kit.selected_tone, e.target.value)}
          rows={4}
          className="w-full resize-y rounded-2xl border-2 border-[#1E1B4B] bg-[#FFFDF7] px-4 py-3 text-[15px] font-medium leading-relaxed text-[#1E1B4B] transition-colors focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-[#4C4591] dark:bg-[#131126] dark:text-[#F5F3FF] dark:focus:border-[#FACC15]"
        />

        <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="pop-btn-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#8B5CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#7C3AED]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 stroke-[3]" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 stroke-[2.5]" />
                <span>Copy draft</span>
              </>
            )}
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pop-btn-sm inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#10B981] px-4 py-2 text-xs font-bold text-[#1E1B4B]"
          >
            <MessageCircle className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Open in WhatsApp</span>
          </a>

          <a
            href={mailtoUrl}
            className="pop-btn-sm inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#FF6B6B] px-4 py-2 text-xs font-bold text-[#1E1B4B]"
          >
            <Mail className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Open in Email</span>
          </a>
        </div>
      </div>

      {/* Call Script (Electric Violet Accent) & Checklist Split */}
      <div className="grid gap-6 border-b-2 border-[#1E1B4B] px-6 py-5 md:grid-cols-2 dark:border-[#4C4591]">
        <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#8B5CF6]/12 p-4 dark:border-[#4C4591] dark:bg-[#8B5CF6]/18">
          <h3 className="font-display text-sm font-bold text-[#5B21B6] dark:text-[#DDD6FE]">
            Phone / Call Script
          </h3>
          <ol className="mt-3 space-y-2.5">
            {kit.call_script.map((point, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-sm font-medium leading-relaxed text-[#1E1B4B] dark:text-[#F5F3FF]"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#1E1B4B] bg-[#8B5CF6] font-mono text-[11px] font-bold tabular-nums text-white dark:border-[#4C4591]">
                  {idx + 1}
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-2xl border-2 border-[#1E1B4B] bg-[#10B981]/12 p-4 dark:border-[#4C4591] dark:bg-[#10B981]/15">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#065F46] dark:text-[#A7F3D0]">
              Quick Checklist
            </h3>
            <span className="font-mono text-xs font-bold tabular-nums text-[#065F46] dark:text-[#6EE7B7]">
              {completedChecks}/{kit.checklist.length}
            </span>
          </div>
          <ul className="mt-3 space-y-2">
            {kit.checklist.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onToggleChecklist(kit.id, item.id)}
                  className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg py-1 text-left text-sm font-medium transition-opacity hover:opacity-85"
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-[#1E1B4B] transition-colors dark:border-[#4C4591] ${
                      item.done
                        ? "bg-[#10B981] text-[#1E1B4B]"
                        : "bg-white dark:bg-[#131126]"
                    }`}
                  >
                    {item.done && <Check className="h-3.5 w-3.5 stroke-[3.5]" />}
                  </span>
                  <span
                    className={`leading-relaxed ${
                      item.done
                        ? "text-[#1E1B4B]/50 line-through dark:text-[#C4B5FD]/50"
                        : "text-[#1E1B4B] dark:text-[#F5F3FF]"
                    }`}
                  >
                    {item.text}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Excuse & Objection Handler (Sunny Coral Alert Accent) */}
      <div className="border-b-2 border-[#1E1B4B] bg-[#FF6B6B]/10 px-6 py-4 dark:border-[#4C4591] dark:bg-[#FF6B6B]/12">
        <button
          type="button"
          onClick={handleTogglePushback}
          aria-expanded={pushbackOpen}
          className="flex w-full cursor-pointer items-center justify-between gap-3 py-1 text-left"
        >
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="font-display text-sm font-bold text-[#9F1239] dark:text-[#FFD6D6]">
              What if they push back?
            </span>
            <span className="text-xs font-semibold text-[#1E1B4B]/70 dark:text-[#FCA5A5]">
              2 instant replies if they say no
            </span>
          </div>
          <span className="pop-btn-sm flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FF6B6B] text-[#1E1B4B]">
            {pushbackOpen ? (
              <ChevronUp className="h-4 w-4 stroke-[2.5]" />
            ) : (
              <ChevronDown className="h-4 w-4 stroke-[2.5]" />
            )}
          </span>
        </button>

        {pushbackOpen && (
          <div className="mt-3 space-y-3 pb-1">
            {isLoadingObjections ? (
              <div className="flex items-center gap-2 py-3 text-xs font-bold text-[#1E1B4B] dark:text-[#FFD6D6]">
                <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.5]" />
                <span>Writing tailored pushback replies...</span>
              </div>
            ) : objections.length > 0 ? (
              <div className="space-y-2.5 pt-1">
                {objections.map((obj, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border-2 border-[#1E1B4B] bg-white p-3.5 dark:border-[#4C4591] dark:bg-[#131126]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#BE123C] dark:text-[#FF6B6B]">
                          If: {obj.scenario}
                        </p>
                        <p className="mt-1 text-sm font-medium leading-relaxed text-[#1E1B4B] dark:text-[#F5F3FF]">
                          &ldquo;{obj.reply}&rdquo;
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyObjection(obj.reply, idx)}
                        className="pop-btn-sm inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#FACC15] px-2.5 py-1.5 text-xs font-bold text-[#1E1B4B]"
                      >
                        {copiedObjectionIdx === idx ? (
                          <>
                            <Check className="h-3 w-3 stroke-[3]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3 stroke-[2.5]" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs font-semibold text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
                <span>{objectionsError || "No pushback replies saved for this older kit yet."}</span>
                <button
                  type="button"
                  onClick={() => onGenerateObjections(kit)}
                  className="cursor-pointer font-bold text-[#8B5CF6] underline dark:text-[#FACC15]"
                >
                  Generate replies
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Focus Timer, Ambient Audio & Chunky Mint Pop "Smash It" Button */}
      <div className="space-y-4 px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="min-w-[148px]">
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`font-mono text-2xl font-bold tabular-nums ${
                    secondsLeft === 0
                      ? "text-[#10B981]"
                      : timerRunning
                        ? "text-[#8B5CF6] dark:text-[#FACC15]"
                        : "text-[#1E1B4B] dark:text-[#F5F3FF]"
                  }`}
                >
                  {formatTimer(secondsLeft)}
                </span>
                <span className="text-xs font-bold text-[#1E1B4B]/65 dark:text-[#C4B5FD]">
                  {secondsLeft === 0 ? "Time's up!" : timerRunning ? "Go!" : "3-min timer"}
                </span>
              </div>
              <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full border-2 border-[#1E1B4B] bg-[#FFFDF7] dark:border-[#4C4591] dark:bg-[#131126]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    timerRunning ? "bg-[#FACC15]" : "bg-[#8B5CF6]"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleTimer}
                aria-label={timerRunning ? "Pause 3-minute timer" : "Start 3-minute timer"}
                className="pop-btn-sm inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[#FACC15] px-3.5 text-xs font-bold text-[#1E1B4B]"
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5 stroke-[2.5]" /> : <Play className="h-3.5 w-3.5 stroke-[2.5]" />}
                <span>{timerRunning ? "Pause" : secondsLeft === 0 ? "Restart" : "Start"}</span>
              </button>
              <button
                type="button"
                onClick={handleResetTimer}
                aria-label="Reset timer"
                title="Reset timer to 3:00"
                className="pop-btn-sm flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl bg-white text-[#1E1B4B] dark:bg-[#131126] dark:text-[#F5F3FF]"
              >
                <RotateCcw className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Smash It / I Did It Button with Colorful 4-Color Confetti Burst */}
          <div className="relative">
            {celebrating && (
              <div aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 z-20">
                {CONFETTI_PARTICLES.map((p, idx) => (
                  <span
                    key={idx}
                    className={`animate-confetti-fly absolute border border-[#1E1B4B] ${
                      p.shape === "circle"
                        ? "h-3 w-3 rounded-full"
                        : p.shape === "rect"
                          ? "h-2.5 w-4 rounded-xs"
                          : "h-3 w-3 rounded-xs"
                    }`}
                    style={
                      {
                        backgroundColor: p.color,
                        "--tx": p.tx,
                        "--ty": p.ty,
                        "--rot": p.rot,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleDoneClick}
              className="pop-btn inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-2xl bg-[#10B981] px-6 py-3 text-sm font-bold text-[#1E1B4B]"
            >
              <CheckCircle2 className="h-5 w-5 stroke-[2.5]" />
              <span>Smash It · I Did It</span>
            </button>
          </div>
        </div>

        {/* Ambient Focus Audio Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-[#1E1B4B]/20 pt-3.5 dark:border-[#4C4591]/50">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
              Focus audio:
            </span>
            <div
              role="radiogroup"
              aria-label="Ambient focus soundscape"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  { id: "off", label: "Off", icon: VolumeX, activeCls: "bg-[#1E1B4B] text-white dark:bg-[#F5F3FF] dark:text-[#1E1B4B]" },
                  { id: "rain", label: "Soft rain", icon: CloudRain, activeCls: "bg-[#8B5CF6] text-white" },
                  { id: "brown", label: "Brown noise", icon: Waves, activeCls: "bg-[#FACC15] text-[#1E1B4B]" },
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const active = soundscapeMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSetSoundscape(option.id)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[#1E1B4B] px-3 py-1 text-xs font-bold transition-all active:translate-x-[1px] active:translate-y-[1px] dark:border-[#4C4591] ${
                      active
                        ? `${option.activeCls} shadow-[2px_2px_0px_#1E1B4B] dark:shadow-[2px_2px_0px_#070514]`
                        : "bg-white text-[#1E1B4B] hover:bg-[#FFFDF7] dark:bg-[#131126] dark:text-[#DDD6FE]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {soundscapeMode !== "off" && (
            <label className="flex items-center gap-2 text-xs font-bold text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
              <span>Volume</span>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={soundscapeVolume}
                onChange={(e) => onSetSoundscapeVolume(Number(e.target.value))}
                aria-label="Focus audio volume"
                className="h-2 w-24 cursor-pointer accent-[#8B5CF6] dark:accent-[#FACC15]"
              />
            </label>
          )}
        </div>
      </div>
    </article>
  );
}
