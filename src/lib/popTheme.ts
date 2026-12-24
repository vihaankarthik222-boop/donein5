import type { DraftTone, TaskCategory } from "../types";

export interface CategoryPopStyle {
  bandBg: string;
  bandText: string;
  chipBg: string;
  chipText: string;
  badgeBg: string;
  accentDot: string;
}

export const CATEGORY_POP_STYLES: Record<TaskCategory, CategoryPopStyle> = {
  Message: {
    bandBg: "bg-[#FF6B6B]",
    bandText: "text-[#1E1B4B]",
    chipBg: "bg-[#FF6B6B]/20 dark:bg-[#FF6B6B]/25",
    chipText: "text-[#1E1B4B] dark:text-[#FFD6D6]",
    badgeBg: "bg-[#FF6B6B] text-[#1E1B4B]",
    accentDot: "bg-[#FF6B6B]",
  },
  "Phone Call": {
    bandBg: "bg-[#8B5CF6]",
    bandText: "text-white",
    chipBg: "bg-[#8B5CF6]/18 dark:bg-[#8B5CF6]/30",
    chipText: "text-[#1E1B4B] dark:text-[#DDD6FE]",
    badgeBg: "bg-[#8B5CF6] text-white",
    accentDot: "bg-[#8B5CF6]",
  },
  "Admin/Errand": {
    bandBg: "bg-[#10B981]",
    bandText: "text-[#1E1B4B]",
    chipBg: "bg-[#10B981]/20 dark:bg-[#10B981]/25",
    chipText: "text-[#1E1B4B] dark:text-[#A7F3D0]",
    badgeBg: "bg-[#10B981] text-[#1E1B4B]",
    accentDot: "bg-[#10B981]",
  },
  Personal: {
    bandBg: "bg-[#FACC15]",
    bandText: "text-[#1E1B4B]",
    chipBg: "bg-[#FACC15]/30 dark:bg-[#FACC15]/25",
    chipText: "text-[#1E1B4B] dark:text-[#FEF08A]",
    badgeBg: "bg-[#FACC15] text-[#1E1B4B]",
    accentDot: "bg-[#FACC15]",
  },
};

export const TONE_POP_META: Record<
  DraftTone,
  { label: string; activeBg: string; activeText: string; idleHover: string }
> = {
  polite: {
    label: "Sweet",
    activeBg: "bg-[#FF6B6B]",
    activeText: "text-[#1E1B4B]",
    idleHover: "hover:bg-[#FF6B6B]/20",
  },
  direct: {
    label: "Straight",
    activeBg: "bg-[#10B981]",
    activeText: "text-[#1E1B4B]",
    idleHover: "hover:bg-[#10B981]/20",
  },
  firm: {
    label: "Boss Mode",
    activeBg: "bg-[#8B5CF6]",
    activeText: "text-white",
    idleHover: "hover:bg-[#8B5CF6]/20",
  },
};

export function getToneLabel(tone: DraftTone): string {
  return TONE_POP_META[tone]?.label || tone;
}
