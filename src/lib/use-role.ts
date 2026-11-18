"use client";

import { useEffect, useState } from "react";
import { fetchRole } from "@/lib/content/queries";
import { getSupabase } from "@/lib/supabase/client";
import { useApp } from "@/stores/app";

/**
 * The signed-in account's role (student, parent, teacher, reviewer, admin). Null when signed
 * out or when Supabase isn't configured; undefined while it is being fetched.
 */
export function useAccountRole(): string | null | undefined {
  const uid = useApp((s) => s.session?.user.id ?? null);
  const [found, setFound] = useState<{ uid: string; role: string | null } | null>(null);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !uid) return;
    let alive = true;
    fetchRole(sb, uid).then(
      (role) => alive && setFound({ uid, role }),
      () => alive && setFound({ uid, role: null }),
    );
    return () => {
      alive = false;
    };
  }, [uid]);
  if (!uid || !getSupabase()) return null;
  return found?.uid === uid ? found.role : undefined;
}
