"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";

export type Remote<T> =
  { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };

/**
 * Loads `fetcher(supabase)` for `key` (null = don't load). `reload()` fetches again; the last data
 * stays on screen meanwhile. Results for an old key are ignored.
 */
export function useRemote<T>(
  key: string | null,
  fetcher: (sb: SupabaseClient) => Promise<T>,
): Remote<T> & { reload: () => void } {
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<{ key: string; state: Remote<T> } | null>(null);
  useEffect(() => {
    const sb = getSupabase();
    if (!key || !sb) return;
    let alive = true;
    fetcher(sb).then(
      (data) => alive && setResult({ key, state: { status: "ready", data } }),
      (e: unknown) =>
        alive &&
        setResult({
          key,
          state: { status: "error", message: e instanceof Error ? e.message : String(e) },
        }),
    );
    return () => {
      alive = false;
    };
    // `fetcher` is rebuilt every render; `key` captures what it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const state: Remote<T> = result && result.key === key ? result.state : { status: "loading" };
  return { ...state, reload };
}
