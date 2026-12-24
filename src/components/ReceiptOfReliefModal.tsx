import { useEffect, useState } from "react";
import { Check, Copy, Download, MessageCircle, X } from "lucide-react";
import type { BadgeStats, CompletedTask } from "../types";
import { getLocalDayKey, getTaskMinutesSaved } from "../lib/badges";

interface ReceiptOfReliefModalProps {
  open: boolean;
  onClose: () => void;
  completedTasks: CompletedTask[];
  stats: BadgeStats;
  queueCount: number;
  clutterPercent: number;
}

export function ReceiptOfReliefModal({
  open,
  onClose,
  completedTasks,
  stats,
  queueCount,
  clutterPercent,
}: ReceiptOfReliefModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const todayKey = getLocalDayKey();
  const todaysTasks = completedTasks.filter((t) => t.completed_day === todayKey);
  const displayTasks = todaysTasks.length > 0 ? todaysTasks : completedTasks.slice(0, 6);
  const minsForReceipt =
    todaysTasks.length > 0 ? stats.minutesSavedToday : stats.minutesSavedThisWeek;
  const heading =
    queueCount === 0 && todaysTasks.length > 0
      ? "Queue Cleared!"
      : todaysTasks.length > 0
        ? "Today's Relief"
        : "Weekly Receipt";
  const dateLabel = new Date().toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const receiptNo = `#${todayKey.replace(/-/g, "")}`;

  const shareText = [
    `DoneIn5 — ${heading} (${dateLabel})`,
    `${displayTasks.length} ${displayTasks.length === 1 ? "task" : "tasks"} smashed · ~${minsForReceipt} mins of stress saved`,
    `${stats.currentStreak}-day clearing streak · Brain clutter left: ${clutterPercent}%`,
    "",
    ...displayTasks.slice(0, 6).map((t) => `✓ ${t.task_title} (+${getTaskMinutesSaved(t)}m)`),
    "",
    "Clear your own life admin at donein5.vercel.app",
  ].join("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      const temp = document.createElement("textarea");
      temp.value = shareText;
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      document.body.removeChild(temp);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPng = () => {
    setDownloading(true);
    try {
      const scale = 2;
      const width = 440;
      const rows = displayTasks.slice(0, 8);
      const height = Math.max(540, 380 + rows.length * 36);

      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.scale(scale, scale);

      // Deep indigo arcade backdrop
      ctx.fillStyle = "#131126";
      ctx.fillRect(0, 0, width, height);

      // Subtle playful dots
      ctx.fillStyle = "rgba(139, 92, 246, 0.28)";
      for (let gx = 16; gx < width; gx += 22) {
        for (let gy = 16; gy < height; gy += 22) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const pad = 26;
      const cardW = width - pad * 2;
      const cardH = height - pad * 2;

      // Hard 3D shadow
      ctx.fillStyle = "#8B5CF6";
      ctx.fillRect(pad + 6, pad + 6, cardW, cardH);

      // Cream receipt card
      ctx.fillStyle = "#FFFDF7";
      ctx.fillRect(pad, pad, cardW, cardH);

      // 4-color top arcade stripe
      const stripeW = cardW / 4;
      ctx.fillStyle = "#FF6B6B";
      ctx.fillRect(pad, pad, stripeW, 10);
      ctx.fillStyle = "#FACC15";
      ctx.fillRect(pad + stripeW, pad, stripeW, 10);
      ctx.fillStyle = "#10B981";
      ctx.fillRect(pad + stripeW * 2, pad, stripeW, 10);
      ctx.fillStyle = "#8B5CF6";
      ctx.fillRect(pad + stripeW * 3, pad, stripeW, 10);

      // Crisp dark border
      ctx.strokeStyle = "#1E1B4B";
      ctx.lineWidth = 3;
      ctx.strokeRect(pad, pad, cardW, cardH);

      ctx.fillStyle = "#1E1B4B";
      ctx.textAlign = "center";
      ctx.font = "800 24px system-ui, -apple-system, sans-serif";
      ctx.fillText("DoneIn5", width / 2, pad + 52);

      ctx.fillStyle = "#5B21B6";
      ctx.font = "700 11px ui-monospace, monospace";
      ctx.fillText(`RECEIPT OF RELIEF  ${receiptNo}`, width / 2, pad + 72);
      ctx.fillStyle = "#4B5563";
      ctx.fillText(dateLabel.toUpperCase(), width / 2, pad + 88);

      // Highlighted Mint banner for headline
      ctx.fillStyle = "#10B981";
      ctx.fillRect(pad + 36, pad + 106, cardW - 72, 38);
      ctx.strokeStyle = "#1E1B4B";
      ctx.lineWidth = 2;
      ctx.strokeRect(pad + 36, pad + 106, cardW - 72, 38);

      ctx.fillStyle = "#1E1B4B";
      ctx.font = "800 20px system-ui, -apple-system, sans-serif";
      ctx.fillText(heading, width / 2, pad + 132);

      const drawDashedLine = (y: number) => {
        ctx.save();
        ctx.strokeStyle = "#1E1B4B";
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(pad + 24, y);
        ctx.lineTo(width - pad - 24, y);
        ctx.stroke();
        ctx.restore();
      };

      drawDashedLine(pad + 164);

      let y = pad + 194;
      ctx.textAlign = "left";
      for (const task of rows) {
        const title =
          task.task_title.length > 30
            ? `${task.task_title.slice(0, 29)}…`
            : task.task_title;
        ctx.fillStyle = "#1E1B4B";
        ctx.font = "700 13px system-ui, -apple-system, sans-serif";
        ctx.fillText(`✓  ${title}`, pad + 24, y);

        ctx.textAlign = "right";
        ctx.fillStyle = "#047857";
        ctx.font = "700 12px ui-monospace, monospace";
        ctx.fillText(`${getTaskMinutesSaved(task)}m`, width - pad - 24, y);
        ctx.textAlign = "left";
        y += 30;
      }

      if (displayTasks.length > 8) {
        ctx.fillStyle = "#5B21B6";
        ctx.font = "700 11px ui-monospace, monospace";
        ctx.fillText(`+ ${displayTasks.length - 8} more smashed`, pad + 24, y);
        y += 24;
      }

      drawDashedLine(y + 4);
      y += 30;

      const drawStatRow = (label: string, val: string, highlight = false) => {
        ctx.fillStyle = "#1E1B4B";
        ctx.font = `${highlight ? "800" : "600"} 12px ui-monospace, monospace`;
        ctx.textAlign = "left";
        ctx.fillText(label, pad + 24, y);
        ctx.textAlign = "right";
        ctx.fillStyle = highlight ? "#5B21B6" : "#1E1B4B";
        ctx.fillText(val, width - pad - 24, y);
        y += 24;
      };

      drawStatRow("TASKS SMASHED", String(displayTasks.length), true);
      drawStatRow("STRESS SAVED", `~${minsForReceipt} MINS`, true);
      drawStatRow("ACTIVE STREAK", `${stats.currentStreak} DAYS`);
      drawStatRow("BRAIN CLUTTER LEFT", `${clutterPercent}%`);

      drawDashedLine(y + 2);

      ctx.textAlign = "center";
      ctx.fillStyle = "#1E1B4B";
      ctx.font = "700 11px ui-monospace, monospace";
      ctx.fillText("MENTAL WEIGHT OFFICIALLY CLEARED", width / 2, height - pad - 34);
      ctx.fillStyle = "#8B5CF6";
      ctx.fillText("donein5.vercel.app", width / 2, height - pad - 16);

      const url = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = url;
      link.download = `donein5-receipt-${todayKey}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      window.setTimeout(() => setDownloading(false), 300);
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
    >
      <div
        className="fixed inset-0 bg-[#131126]/82 backdrop-blur-[4px]"
        onClick={onClose}
      />

      <div className="animate-done-pop relative my-auto w-full max-w-sm">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close receipt"
          className="pop-btn-sm absolute -top-12 right-0 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#FF6B6B] text-[#1E1B4B]"
        >
          <X className="h-4 w-4 stroke-[2.5]" />
        </button>

        {/* Screenshot-ready Neo-Brutalist Pop Receipt */}
        <div className="overflow-hidden rounded-3xl border-2 border-[#1E1B4B] bg-[#FFFDF7] shadow-[6px_6px_0px_#8B5CF6] dark:border-[#4C4591] dark:bg-[#1D193A]">
          <div className="grid h-3 grid-cols-4 border-b-2 border-[#1E1B4B] dark:border-[#4C4591]">
            <div className="bg-[#FF6B6B]" />
            <div className="bg-[#FACC15]" />
            <div className="bg-[#10B981]" />
            <div className="bg-[#8B5CF6]" />
          </div>

          <div className="px-6 pt-6 pb-5 text-[#1E1B4B] dark:text-[#F5F3FF]">
            <div className="text-center">
              <p className="font-display text-2xl font-bold tracking-tight">DoneIn5</p>
              <p className="mt-1 font-mono text-[11px] font-bold tracking-wider text-[#8B5CF6] dark:text-[#FACC15]">
                RECEIPT OF RELIEF · {receiptNo}
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-medium opacity-70">
                {dateLabel}
              </p>
              <h2
                id="receipt-modal-title"
                className="mt-4 inline-block rounded-2xl border-2 border-[#1E1B4B] bg-[#10B981] px-4 py-1.5 font-display text-xl font-bold text-[#1E1B4B] shadow-[3px_3px_0px_#1E1B4B]"
              >
                {heading}
              </h2>
            </div>

            <div className="my-4 border-t-2 border-dashed border-[#1E1B4B]/25 dark:border-[#4C4591]" />

            <ul className="space-y-2.5 text-sm font-bold">
              {displayTasks.slice(0, 8).map((task) => (
                <li key={task.id} className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 items-start gap-2">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[#1E1B4B] bg-[#10B981] text-[#1E1B4B]">
                      <Check className="h-3 w-3 stroke-[3.5]" />
                    </span>
                    <span className="truncate">{task.task_title}</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[#047857] dark:text-[#34D399]">
                    {getTaskMinutesSaved(task)}m
                  </span>
                </li>
              ))}
              {displayTasks.length > 8 && (
                <li className="font-mono text-xs font-bold text-[#8B5CF6] dark:text-[#FACC15]">
                  + {displayTasks.length - 8} more smashed
                </li>
              )}
            </ul>

            <div className="my-4 border-t-2 border-dashed border-[#1E1B4B]/25 dark:border-[#4C4591]" />

            <dl className="space-y-2 font-mono text-xs tabular-nums">
              <div className="flex items-center justify-between font-bold">
                <dt className="opacity-75">TASKS SMASHED</dt>
                <dd className="text-[#8B5CF6] dark:text-[#FACC15]">{displayTasks.length}</dd>
              </div>
              <div className="flex items-center justify-between font-bold">
                <dt className="opacity-75">STRESS SAVED</dt>
                <dd className="text-[#047857] dark:text-[#34D399]">~{minsForReceipt} mins</dd>
              </div>
              <div className="flex items-center justify-between font-semibold">
                <dt className="opacity-75">ACTIVE STREAK</dt>
                <dd>{stats.currentStreak} days</dd>
              </div>
              <div className="flex items-center justify-between font-semibold">
                <dt className="opacity-75">BRAIN CLUTTER</dt>
                <dd>{clutterPercent}%</dd>
              </div>
            </dl>

            <div className="mt-5 border-t-2 border-dashed border-[#1E1B4B]/25 pt-4 text-center font-mono text-[11px] font-bold dark:border-[#4C4591]">
              <p className="opacity-80">Mental weight officially cleared</p>
              <p className="mt-0.5 text-[#8B5CF6] dark:text-[#FACC15]">donein5.vercel.app</p>
            </div>
          </div>
        </div>

        {/* Share controls */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={downloading}
            className="pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-2xl bg-[#FACC15] px-4 py-2 text-xs font-bold text-[#1E1B4B]"
          >
            <Download className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>{downloading ? "Saving..." : "Download PNG"}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="pop-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-2xl bg-[#8B5CF6] px-3.5 py-2 text-xs font-bold text-white"
          >
            {copied ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : <Copy className="h-3.5 w-3.5 stroke-[2.5]" />}
            <span>{copied ? "Copied" : "Copy text"}</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pop-btn-sm inline-flex items-center gap-1.5 rounded-2xl bg-[#10B981] px-3.5 py-2 text-xs font-bold text-[#1E1B4B]"
          >
            <MessageCircle className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
