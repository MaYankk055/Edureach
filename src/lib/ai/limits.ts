import { dayKey } from "@/lib/engine/rewards";

/** Daily AI allowance per learner (FR-AI-6). */
export interface Usage {
  allowed: boolean;
  used: number;
  limit: number;
}

export interface UsageLimiter {
  /** Counts one request if the learner is under today's limit. */
  take(profileId: string, limit: number): Promise<Usage>;
  /** Today's count, without taking one. */
  peek(profileId: string): Promise<number>;
}

/** In-process limiter for development and tests (one server only; resets on restart). */
export class MemoryLimiter implements UsageLimiter {
  private counts = new Map<string, number>();
  constructor(private readonly now: () => number = Date.now) {}

  private key(profileId: string) {
    return `${profileId}:${dayKey(this.now())}`;
  }

  async take(profileId: string, limit: number): Promise<Usage> {
    const k = this.key(profileId);
    const used = this.counts.get(k) ?? 0;
    if (used >= limit) return { allowed: false, used, limit };
    this.counts.set(k, used + 1);
    return { allowed: true, used: used + 1, limit };
  }

  async peek(profileId: string): Promise<number> {
    return this.counts.get(this.key(profileId)) ?? 0;
  }
}

/** Minimal shape of a supabase-js client's rpc(), so this file doesn't depend on the SDK. */
export interface RpcClient {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

/** Production limiter: `public.ai_usage_take()` in Postgres, atomic per learner and IST day. */
export class PostgresLimiter implements UsageLimiter {
  constructor(private readonly db: RpcClient) {}

  async take(profileId: string, limit: number): Promise<Usage> {
    const { data, error } = await this.db.rpc("ai_usage_take", {
      p_profile: profileId,
      p_limit: limit,
    });
    if (error) throw new Error(`ai_usage_take: ${error.message}`);
    const row = (Array.isArray(data) ? data[0] : data) as {
      allowed: boolean;
      used: number;
      ai_limit: number;
    };
    return { allowed: row.allowed, used: row.used, limit: row.ai_limit };
  }

  async peek(profileId: string): Promise<number> {
    const { data, error } = await this.db.rpc("ai_usage_peek", { p_profile: profileId });
    if (error) throw new Error(`ai_usage_peek: ${error.message}`);
    return Number(data ?? 0);
  }
}

/**
 * A per-IP burst limit for /api/* (sliding window, per server instance). It only blunts floods;
 * the daily allowance above is the real limit.
 */
export class BurstLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private readonly max = 20,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  allow(key: string): boolean {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((h) => t - h < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(t);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) this.hits.clear(); // bound memory
    return true;
  }
}
