import {
  Award,
  BookOpen,
  Camera,
  Download,
  Gauge,
  HeartHandshake,
  House,
  ListChecks,
  MessageCircleQuestion,
  NotebookPen,
  School,
  ScrollText,
  ShieldCheck,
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

/** Screens for adults (teacher, parent, reviewer, admin), shown by account role. */
export interface RoleNavItem extends NavItem {
  roles: readonly string[] | "signedIn";
}

export const ROLE_NAV: RoleNavItem[] = [
  { href: "/family", key: "family", icon: HeartHandshake, roles: "signedIn" },
  { href: "/teach", key: "teach", icon: School, roles: ["teacher", "admin"] },
  { href: "/review", key: "review", icon: ShieldCheck, roles: ["reviewer", "admin"] },
  { href: "/admin", key: "admin", icon: Gauge, roles: ["admin"] },
];

export function roleNavFor(role: string | null | undefined, signedIn: boolean): RoleNavItem[] {
  if (!signedIn) return [];
  return ROLE_NAV.filter((i) => i.roles === "signedIn" || (!!role && i.roles.includes(role)));
}

export function isActive(pathname: string, href: string) {
  if (href === "/courses" && (pathname === "/lesson" || pathname.startsWith("/lesson/")))
    return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}
