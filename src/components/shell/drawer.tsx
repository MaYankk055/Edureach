"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Wordmark } from "@/components/ui/logo";
import { SidebarNav } from "./sidebar";

/**
 * Phone navigation drawer. Uses the native <dialog> element, which gives focus trapping,
 * Escape-to-close and an inert background for free (and works on Android 8+ Chrome).
 */
export function NavDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("a11y");
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={t("mainNav")}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // tap on the backdrop
      }}
      className="bg-card m-0 h-dvh max-h-dvh w-[86vw] max-w-80 p-0 backdrop:bg-slate-900/40"
    >
      <div className="flex h-full flex-col overflow-y-auto px-3.5 pt-3 pb-5">
        <div className="flex items-center justify-between px-1.5">
          <Wordmark compact />
          <button
            type="button"
            onClick={onClose}
            aria-label={t("closeMenu")}
            className="hover:bg-wash grid size-11 place-items-center rounded-xl"
          >
            <X aria-hidden className="size-6" />
          </button>
        </div>
        <SidebarNav onNavigate={onClose} />
      </div>
    </dialog>
  );
}
