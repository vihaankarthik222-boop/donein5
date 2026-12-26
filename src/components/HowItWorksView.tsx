import { ArrowRight } from "lucide-react";

interface HowItWorksViewProps {
  onGoToWorkspace: () => void;
}

const STEPS = [
  {
    num: "01",
    color: "bg-[#FF6B6B] text-[#1E1B4B]",
    title: "Brain dump the nagging task",
    body: "Type a rough sentence or tap the mic button to speak it out loud. No categories, due dates, or project folders required.",
  },
  {
    num: "02",
    color: "bg-[#8B5CF6] text-white",
    title: "Get a ready-to-send Execution Kit",
    body: "In a couple of seconds, DoneIn5 writes a 30-second starting move, three tones (Sweet, Straight, Boss Mode), a phone script, and instant pushback replies.",
  },
  {
    num: "03",
    color: "bg-[#10B981] text-[#1E1B4B]",
    title: "Smash it and keep your streak",
    body: "Switch tones instantly, send straight to WhatsApp or Email, turn on Soft Rain or Brown Noise, and hit Smash It to earn XP badges and your Daily Receipt.",
  },
];

export function HowItWorksView({ onGoToWorkspace }: HowItWorksViewProps) {
  return (
    <div className="mx-auto max-w-[820px] space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#1E1B4B] sm:text-4xl dark:text-[#F5F3FF]">
          How DoneIn5 works
        </h1>
        <p className="mt-2 max-w-[62ch] text-[15px] font-medium leading-relaxed text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
          Most procrastination is friction, not laziness. DoneIn5 removes the blank page and gives you the smallest physical step plus the exact words to hit send.
        </p>
      </div>

      <div className="space-y-4">
        {STEPS.map((step) => (
          <div
            key={step.num}
            className="pop-card grid gap-4 bg-white p-6 sm:grid-cols-12 sm:items-center dark:bg-[#1D193A]"
          >
            <div className="sm:col-span-2">
              <span
                className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#1E1B4B] font-mono text-lg font-bold tabular-nums dark:border-[#4C4591] ${step.color}`}
              >
                {step.num}
              </span>
            </div>
            <div className="sm:col-span-10">
              <h2 className="font-display text-xl font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
                {step.title}
              </h2>
              <p className="mt-1 text-[15px] font-medium leading-relaxed text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
                {step.body}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="pop-card bg-[#FACC15] p-6 text-[#1E1B4B]">
          <h2 className="font-display text-lg font-bold">
            Guest-first with optional sync
          </h2>
          <p className="mt-2 text-sm font-medium leading-relaxed opacity-90">
            Start instantly in Guest Mode with your queue, wins, streaks, and XP saved right in this browser. Sign in with Google anytime to back up and sync across devices—or export a JSON/CSV copy.
          </p>
        </div>

        <div className="pop-card bg-white p-6 dark:bg-[#1D193A]">
          <h2 className="font-display text-lg font-bold text-[#1E1B4B] dark:text-[#F5F3FF]">
            Shortcuts and limits
          </h2>
          <ul className="mt-3 space-y-2.5 text-sm font-medium text-[#1E1B4B]/80 dark:text-[#DDD6FE]">
            <li className="flex items-center justify-between gap-2">
              <span>Generate kit</span>
              <kbd className="rounded-lg border-2 border-[#1E1B4B] bg-[#FFFDF7] px-2 py-0.5 font-mono text-xs font-bold text-[#1E1B4B] dark:border-[#4C4591] dark:bg-[#131126] dark:text-[#FACC15]">
                Ctrl / ⌘ + Enter
              </kbd>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>Tone switching</span>
              <span className="font-bold text-[#047857] dark:text-[#34D399]">Instant · 0 credits</span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>Daily kit allowance</span>
              <span className="font-mono text-xs font-bold tabular-nums">20 / day</span>
            </li>
          </ul>
        </div>
      </div>

      <div>
        <button
          type="button"
          onClick={onGoToWorkspace}
          className="pop-btn inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-[#8B5CF6] px-6 py-3 text-sm font-bold text-white"
        >
          <span>Back to Workspace</span>
          <ArrowRight className="h-4 w-4 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
}
