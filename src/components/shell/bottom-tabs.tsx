"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { BOTTOM_TABS, isActive } from "./nav-items";

/** Phone-only bottom tab bar: icon + word for young and low-literacy learners. */
export function BottomTabs() {
  const t = useTranslations();
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("a11y.bottomNav")}
      className="border-line bg-card sticky bottom-0 z-20 border-t-[1.5px] pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {BOTTOM_TABS.map((tab) => {
          const active = isActive(pathname, tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold",
                  active ? "text-primary-strong" : "text-muted",
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-14 place-items-center rounded-full",
                    active && "bg-primary-soft",
                  )}
                >
                  <tab.icon aria-hidden className="size-6" />
                </span>
                {t(`nav.${tab.key}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
