import {
  Award,
  BookOpen,
  Camera,
  Download,
  FileText,
  House,
  ListChecks,
  MessageCircle,
  NotebookPen,
  Trophy,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  key: string; // nav.<key> message
  icon: LucideIcon;
}

export const HOME: NavItem = { href: "/home", key: "home", icon: House };

export const LEARNING_TOOLS: NavItem[] = [
  { href: "/tutor", key: "tutor", icon: MessageCircle },
  { href: "/homework", key: "homework", icon: NotebookPen },
  { href: "/quiz", key: "quiz", icon: ListChecks },
  { href: "/photo", key: "photo", icon: Camera },
  { href: "/summary", key: "summary", icon: FileText },
  { href: "/courses", key: "courses", icon: BookOpen },
  { href: "/downloads", key: "downloads", icon: Download },
];

export const PROGRESS: NavItem[] = [
  { href: "/leaderboard", key: "leaderboard", icon: Trophy },
  { href: "/badges", key: "badges", icon: Award },
];

/** Feature pages that exist as routes but are built in later phases. */
export const COMING_SOON = [...LEARNING_TOOLS, ...PROGRESS].map((i) => i.href.slice(1));
