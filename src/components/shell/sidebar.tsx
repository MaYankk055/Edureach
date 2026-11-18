"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useAccountRole } from "@/lib/use-role";
import { useApp } from "@/stores/app";
import { NAV_SECTIONS, isActive, roleNavFor, type NavItem } from "./nav-items";
import { UsageMeter } from "./usage-meter";

/** Navigation shared by the desktop sidebar and the phone drawer. */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const signedIn = useApp((s) => !!s.session);
  const role = useAccountRole();
  const adult = roleNavFor(role, signedIn);
  const sections: { key: string; items: NavItem[] }[] = adult.length
    ? [...NAV_SECTIONS, { key: "adults", items: adult }]
    : NAV_SECTIONS;
  return (
    <div className="flex h-full flex-col gap-1">
      {sections.map((section) => (
        <div key={section.key} className="flex flex-col gap-0.5">
          <h2 className="text-muted mx-2.5 mt-3.5 mb-1.5 text-xs font-bold tracking-[0.09em] uppercase">
            {t(section.key)}
          </h2>
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-12 items-center gap-3 rounded-xl px-3 text-[15.5px] font-semibold",
                      active
                        ? "bg-primary-soft text-primary-strong"
                        : "text-ink hover:bg-wash [&_svg]:text-muted",
                    )}
                  >
                    <item.icon aria-hidden className="size-5.5 shrink-0" />
                    <span className="flex-1">{t(item.key)}</span>
                    {item.onlineOnly ? (
                      <span className="bg-wash text-muted rounded-md px-1.5 py-0.5 text-[11px] font-bold">
                        {t("onlineOnly")}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="mt-auto flex flex-col gap-2 pt-4">
        <UsageMeter />
        <nav aria-label={t("help")} className="text-muted flex gap-3.5 px-2.5 pt-1 text-[13px]">
          <Link href="/settings" onClick={onNavigate} className="hover:text-ink">
            {t("settings")}
          </Link>
          <Link href="/privacy" onClick={onNavigate} className="hover:text-ink">
            {t("privacy")}
          </Link>
          <Link href="/terms" onClick={onNavigate} className="hover:text-ink">
            {t("terms")}
          </Link>
        </nav>
      </div>
    </div>
  );
}
