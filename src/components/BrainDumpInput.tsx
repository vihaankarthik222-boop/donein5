import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowRight, Clock, Loader2, Mic, MicOff, Sparkles } from "lucide-react";
import type { QuotaInfo } from "../types";
import { getNextUtcMidnightIso } from "../lib/storage";

function formatCountdown(targetIso: string): string {
  const targetMs = targetIso ? new Date(targetIso).getTime() : new Date(getNextUtcMidnightIso()).getTime();
  const diffSec = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, "0")}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
}

interface BrainDumpInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (taskText: string) => void;
  isGenerating: boolean;
  error: string | null;
  onDismissError: () => void;
  quota: QuotaInfo | null;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
}

const QUICK_STARTS = [
  {
    label: "Awkward Reply",
    colorClass: "bg-[#FF6B6B] text-[#1E1B4B]",
    prompt:
      "I need to tell a close friend I cannot make it to their birthday dinner this Saturday without hurting their feelings.",
  },
  {
    label: "Refund / Complaint",
    colorClass: "bg-[#10B981] text-[#1E1B4B]",
    prompt:
      "My online jacket order arrived a week late with a broken zipper and I want a full refund.",
  },
  {
    label: "Follow-Up",
    colorClass: "bg-[#8B5CF6] text-white",
    prompt:
      "I sent my freelance invoice 10 days ago and the client still has not replied or paid.",
  },
  {
    label: "Quick Errand",
    colorClass: "bg-[#FACC15] text-[#1E1B4B]",
    prompt:
      "I have been putting off calling the dentist to reschedule my cleaning appointment for two weeks.",
  },
];

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface SpeechRecognitionResultEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: {
        transcript: string;
      };
    };
  };
}

function getSpeechRecognitionConstructor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function BrainDumpInput({
  value,
  onChange,
  onSubmit,
  isGenerating,
  error,
  onDismissError,
  quota,
  inputRef,
}: BrainDumpInputProps) {
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const baseValueRef = useRef("");

  const speechSupported = Boolean(getSpeechRecognitionConstructor());

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore teardown errors
        }
      }
    };
  }, []);

  const toggleVoice = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      setVoiceNotice("Voice input is not supported in this browser. Try Chrome, Edge, or Safari.");
      return;
    }

    setVoiceNotice(null);
    onDismissError();
    baseValueRef.current = value.trim() ? `${value.trim()} ` : "";

    try {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onresult = (event: SpeechRecognitionResultEvent) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript || "";
        }
        onChange(`${baseValueRef.current}${transcript}`.slice(0, 1000));
      };

      recognition.onerror = (event: { error: string }) => {
        setIsListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceNotice("Microphone permission was blocked. Enable it in your browser settings to dictate.");
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setVoiceNotice("Could not capture voice right now. Please try typing your task.");
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setVoiceNotice("Could not start voice dictation. Please type your task instead.");
    }
  };

  const quotaExhausted = quota !== null && quota.remaining <= 0;
  const resetTargetIso = quota?.resetAt || getNextUtcMidnightIso();
  const [countdownText, setCountdownText] = useState(() => formatCountdown(resetTargetIso));

  useEffect(() => {
    if (!quotaExhausted) return;
    setCountdownText(formatCountdown(resetTargetIso));
    const id = window.setInterval(() => {
      setCountdownText(formatCountdown(resetTargetIso));
    }, 1000);
    return () => window.clearInterval(id);
  }, [quotaExhausted, resetTargetIso]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim() || isGenerating || quotaExhausted) return;
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
    onSubmit(value.trim());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (value.trim() && !isGenerating && !quotaExhausted) {
        onSubmit(value.trim());
      }
    }
  };

  const handleQuickStart = (prompt: string) => {
    if (isGenerating || quotaExhausted) return;
    onDismissError();
    onChange(prompt);
    onSubmit(prompt);
  };

  return (
    <section
      aria-label="Brain dump task input"
      className="pop-card bg-white p-5 sm:p-6 dark:bg-[#1D193A]"
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <label
          htmlFor="brain-dump-input"
          className="font-display text-xl font-bold tracking-tight text-[#1E1B4B] dark:text-[#F5F3FF]"
        >
          What have you been putting off?
        </label>
        {quota && (
          <p className="text-xs font-semibold text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
            <span className="font-mono font-bold tabular-nums text-[#1E1B4B] dark:text-[#FACC15]">
              {quota.remaining}
            </span>{" "}
            / {quota.limit} kits left today
          </p>
        )}
      </div>

      <form onSubmit={handleFormSubmit} className="space-y-4">
        <div className="relative">
          <textarea
            id="brain-dump-input"
            ref={inputRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value.slice(0, 1000));
              if (error) onDismissError();
            }}
            onKeyDown={handleKeyDown}
            rows={2}
            disabled={isGenerating}
            placeholder="e.g., Text my landlord about the leaky kitchen faucet, or call the clinic to move my checkup..."
            className="w-full resize-none rounded-2xl border-2 border-[#1E1B4B] bg-[#FFFDF7] px-4 py-3.5 pr-14 text-[15px] font-medium leading-relaxed text-[#1E1B4B] placeholder-[#1E1B4B]/45 transition-colors focus:border-[#8B5CF6] focus:bg-white focus:outline-none disabled:opacity-60 dark:border-[#4C4591] dark:bg-[#131126] dark:text-[#F5F3FF] dark:placeholder-[#A78BFA]/55 dark:focus:border-[#FACC15]"
          />

          <button
            type="button"
            onClick={toggleVoice}
            disabled={isGenerating}
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
            title={
              !speechSupported
                ? "Voice input not supported in this browser"
                : isListening
                  ? "Listening — click to stop"
                  : "Dictate your task"
            }
            className={`pop-btn-sm absolute right-3 bottom-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl disabled:opacity-50 ${
              isListening
                ? "bg-[#FF6B6B] text-[#1E1B4B]"
                : "bg-[#FACC15] text-[#1E1B4B]"
            }`}
          >
            {isListening ? <MicOff className="h-4 w-4 stroke-[2.5]" /> : <Mic className="h-4 w-4 stroke-[2.5]" />}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {QUICK_STARTS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isGenerating || quotaExhausted}
                onClick={() => handleQuickStart(chip.prompt)}
                className={`pop-btn-sm shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${chip.colorClass}`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={isGenerating || !value.trim() || quotaExhausted}
            className="pop-btn inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#8B5CF6] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#7C3AED] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin stroke-[2.5]" />
                <span>Building kit...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 stroke-[2.5]" />
                <span>Make it easy</span>
                <ArrowRight className="h-4 w-4 stroke-[2.5]" />
              </>
            )}
          </button>
        </div>
      </form>

      {isListening && (
        <p className="mt-3 flex items-center gap-2 text-xs font-bold text-[#FF6B6B]">
          <span className="inline-block h-2.5 w-2.5 rounded-full border border-[#1E1B4B] bg-[#FF6B6B] animate-pulse" aria-hidden="true" />
          Listening... speak your task naturally.
        </p>
      )}

      {voiceNotice && (
        <p className="mt-3 text-xs font-medium text-[#1E1B4B]/70 dark:text-[#C4B5FD]">
          {voiceNotice}
        </p>
      )}

      {quotaExhausted && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#1E1B4B] bg-[#FACC15] px-4 py-3 text-sm font-bold text-[#1E1B4B] shadow-[3px_3px_0px_#1E1B4B]"
        >
          <div className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 shrink-0 stroke-[2.5]" />
            <span>
              You&rsquo;ve used all {quota?.limit ?? 20} free kits for today. Take a breather — your queue is still ready!
            </span>
          </div>
          <span className="shrink-0 rounded-full border-2 border-[#1E1B4B] bg-white px-3 py-1 font-mono text-xs font-bold tabular-nums text-[#1E1B4B]">
            Resets in {countdownText}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-2xl border-2 border-[#1E1B4B] bg-[#FF6B6B]/25 px-4 py-3 text-sm font-semibold text-[#1E1B4B] dark:border-[#FF6B6B] dark:bg-[#FF6B6B]/20 dark:text-[#FFD6D6]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 stroke-[2.5]" />
          <div className="flex-1">
            <p>{error}</p>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="shrink-0 cursor-pointer text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </section>
  );
}
