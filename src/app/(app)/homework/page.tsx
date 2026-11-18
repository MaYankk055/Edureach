"use client";

import { useTranslations } from "next-intl";
import { Chat } from "@/components/ai/chat";
import { useActiveProfile } from "@/components/providers";

export default function HomeworkPage() {
  const t = useTranslations("nav");
  const profile = useActiveProfile();
  if (!profile) return null;
  return <Chat key={profile.id} tool="homework" profile={profile} title={t("homework")} />;
}
