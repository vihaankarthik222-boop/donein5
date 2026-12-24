import {
  Award,
  CheckCircle2,
  Flame,
  Layers,
  MessageSquareText,
  Minimize2,
  PhoneCall,
  Shield,
  Sparkles,
  Target,
  Timer,
  Trophy,
} from "lucide-react";
import type { AchievementBadge } from "../types";

export function BadgeIcon({
  iconKey,
  className = "w-5 h-5",
}: {
  iconKey: AchievementBadge["iconKey"];
  className?: string;
}) {
  switch (iconKey) {
    case "first-step":
      return <CheckCircle2 className={className} />;
    case "hat-trick":
      return <Sparkles className={className} />;
    case "steady-3":
      return <Flame className={className} />;
    case "week-warrior":
      return <Award className={className} />;
    case "fortnight":
      return <Shield className={className} />;
    case "weight-lifter":
      return <Target className={className} />;
    case "closer-25":
      return <Trophy className={className} />;
    case "timer-pro":
      return <Timer className={className} />;
    case "tiny-steps":
      return <Minimize2 className={className} />;
    case "smooth-talker":
      return <MessageSquareText className={className} />;
    case "phone-brave":
      return <PhoneCall className={className} />;
    case "all-rounder":
      return <Layers className={className} />;
  }
}
