import crypto from "node:crypto";
import { sql } from "drizzle-orm";

export type RateLimitEndpoint =
  | "rooms"
  | "rooms_lookup"
  | "rooms_join"
  | "sessions_init"
  | "livekit_token";

export interface RateLimitRule {
  limit: number;
  windowSeconds: number;
}

export const RATE_LIMIT_RULES: Readonly<
  Record<RateLimitEndpoint, RateLimitRule>
> = {
  rooms: { limit: 15, windowSeconds: 3600 },
  rooms_lookup: { limit: 60, windowSeconds: 3600 },
  rooms_join: { limit: 60, windowSeconds: 3600 },
  sessions_init: { limit: 20, windowSeconds: 3600 },
  livekit_token: { limit: 30, windowSeconds: 3600 },
};

export interface RateLimitResult {
  allowed: boolean;
  currentCount: number;
  retryAfterSeconds: number;
}

export function hashClientIp(ip: string): string {
  const normalized = ip.trim() || "unknown";
  return crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 32);
}

export function buildRateLimitKey(
  endpoint: RateLimitEndpoint,
  ip: string,
): string {
  return `${endpoint}:${hashClientIp(ip)}`;
}

/**
 * Evaluasi murni aturan fixed-window untuk kemudahan unit test tanpa DB aktif.
 */
export function evaluateRateLimitWindow(
  existing: { windowStartMs: number; requestCount: number } | null,
  nowMs: number,
  rule: RateLimitRule,
): {
  nextWindowStartMs: number;
  nextCount: number;
  result: RateLimitResult;
} {
  const windowMs = rule.windowSeconds * 1000;
  const shouldReset = !existing || existing.windowStartMs <= nowMs - windowMs;

  const nextWindowStartMs = shouldReset ? nowMs : existing.windowStartMs;
  const nextCount = shouldReset ? 1 : existing.requestCount + 1;
  const allowed = nextCount <= rule.limit;
  const retryAfterSeconds = allowed
    ? 0
    : Math.max(1, Math.ceil((nextWindowStartMs + windowMs - nowMs) / 1000));

  return {
    nextWindowStartMs,
    nextCount,
    result: {
      allowed,
      currentCount: nextCount,
      retryAfterSeconds,
    },
  };
}

/**
 * Rate limiter atomik berbasis PostgreSQL (memanggil public.check_rate_limit via Drizzle).
 * Menggantikan Redis tanpa perlu akun pihak ketiga tambahan.
 */
export async function checkRateLimit(
  endpoint: RateLimitEndpoint,
  ip: string,
): Promise<RateLimitResult> {
  const { db } = await import("@/lib/db");
  const rule = RATE_LIMIT_RULES[endpoint];
  const rateKey = buildRateLimitKey(endpoint, ip);

  const rows = await db.execute<{
    allowed: boolean;
    current_count: number;
    retry_after_seconds: number;
  }>(
    sql`SELECT allowed, current_count, retry_after_seconds FROM public.check_rate_limit(${rateKey}, ${rule.limit}, ${rule.windowSeconds})`,
  );

  const row = rows[0];
  if (!row) {
    return { allowed: true, currentCount: 1, retryAfterSeconds: 0 };
  }

  return {
    allowed: Boolean(row.allowed),
    currentCount: Number(row.current_count),
    retryAfterSeconds: Number(row.retry_after_seconds),
  };
}
