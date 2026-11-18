"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CloudUpload } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { LocalProfile } from "@/lib/db";
import { syncNow } from "@/lib/offline/background";
import { pendingCounts } from "@/lib/offline/sync";
import { useOnline } from "@/lib/use-online";

/** What's saved to the account and what's still only on this phone (Settings). */
export function SyncStatus({ profile, signedIn }: { profile: LocalProfile; signedIn: boolean }) {
  const t = useTranslations("sync");
  const online = useOnline();
  const counts = useLiveQuery(() => pendingCounts(profile.id), [profile.id]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!counts) return null;
  const canSync = signedIn && profile.consent === "granted" && profile.synced;
  const waiting = counts.attempts + counts.xp;
  const when = counts.lastAt
    ? new Date(counts.lastAt).toLocaleString(
        profile.lang === "en" ? "en-IN" : `${profile.lang}-IN`,
        {
          dateStyle: "medium",
          timeStyle: "short",
        },
      )
    : null;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted">
        {!canSync
          ? t("deviceOnly")
          : waiting
            ? t("waiting", { count: waiting })
            : when
              ? t("allSaved", { time: when })
              : t("nothingYet")}
      </p>
      {canSync && counts.deferred ? (
        <p className="text-muted text-sm">{t("deferred", { count: counts.deferred })}</p>
      ) : null}
      {canSync ? (
        <Button
          variant="outline"
          disabled={!online || busy}
          onClick={async () => {
            setBusy(true);
            setNote(null);
            try {
              setNote((await syncNow(profile.id)) ? t("done") : t("failed"));
            } catch {
              setNote(t("failed"));
            } finally {
              setBusy(false);
            }
          }}
        >
          <CloudUpload aria-hidden />
          {busy ? t("saving") : t("saveNow")}
        </Button>
      ) : null}
      {note ? (
        <p role="status" className="text-sm font-semibold">
          {note}
        </p>
      ) : null}
    </div>
  );
}
