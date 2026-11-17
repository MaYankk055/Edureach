import {
  Award,
  BookOpen,
  Camera,
  Download,
  House,
  ListChecks,
  MessageCircleQuestion,
  NotebookPen,
  ScrollText,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  key: string; // nav.<key> message
  icon: LucideIcon;
  /** Needs an internet connection even after Phase 5 (shown with an "online" tag). */
  onlineOnly?: boolean;
}

export const NAV_SECTIONS: { key: "learn" | "tools" | "progress"; items: NavItem[] }[] = [
  {
    key: "learn",
    items: [
      { href: "/home", key: "home", icon: House },
      { href: "/courses", key: "courses", icon: BookOpen },
    ],
  },
  {
    key: "tools",
    items: [
      { href: "/tutor", key: "tutor", icon: MessageCircleQuestion },
      { href: "/homework", key: "homework", icon: NotebookPen },
      { href: "/quiz", key: "quiz", icon: ListChecks },
      { href: "/photo", key: "photo", icon: Camera, onlineOnly: true },
      { href: "/summary", key: "summary", icon: ScrollText },
      { href: "/downloads", key: "downloads", icon: Download },
    ],
  },
  {
    key: "progress",
    items: [
      { href: "/badges", key: "badges", icon: Award },
      { href: "/class-board", key: "classBoard", icon: UsersRound },
    ],
  },
];

/** Phone bottom tab bar: icon + word, five most-used destinations. */
export const BOTTOM_TABS: NavItem[] = [
  { href: "/home", key: "tabHome", icon: House },
  { href: "/courses", key: "tabLearn", icon: BookOpen },
  { href: "/tutor", key: "tabAsk", icon: MessageCircleQuestion },
  { href: "/badges", key: "tabBadges", icon: Award },
  { href: "/settings", key: "tabMe", icon: UserRound },
];

/** Tools that keep a conversation history (second column on desktop). */
export const HISTORY_TOOLS = ["tutor", "homework", "photo"] as const;

/** Routes that exist now but whose feature arrives in a later phase. */
export const COMING_SOON = [
  "courses",
  "tutor",
  "homework",
  "quiz",
  "photo",
  "summary",
  "downloads",
  "badges",
  "class-board",
] as const;
export type ComingSoonSlug = (typeof COMING_SOON)[number];

export const SLUG_TO_NAV_KEY: Record<ComingSoonSlug, string> = {
  courses: "courses",
  tutor: "tutor",
  homework: "homework",
  quiz: "quiz",
  photo: "photo",
  summary: "summary",
  downloads: "downloads",
  badges: "badges",
  "class-board": "classBoard",
};

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
