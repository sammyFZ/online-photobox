import { describe, expect, it } from "vitest";
import {
  buildRateLimitKey,
  evaluateRateLimitWindow,
  hashClientIp,
  RATE_LIMIT_RULES,
} from "@/lib/rate-limit";

describe("rate-limit", () => {
  it("hashes IP addresses consistently without exposing raw IP", () => {
    const ip = "203.0.113.42";
    const hash1 = hashClientIp(ip);
    const hash2 = hashClientIp(ip);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toContain(ip);
    expect(buildRateLimitKey("rooms", ip).startsWith("rooms:")).toBe(true);
  });

  it("increments within active window and rejects when limit is exceeded", () => {
    const rule = RATE_LIMIT_RULES.rooms; // 15 / 3600s
    const start = 1_700_000_000_000;

    const first = evaluateRateLimitWindow(null, start, rule);
    expect(first.result.allowed).toBe(true);
    expect(first.result.currentCount).toBe(1);

    const fifteenth = evaluateRateLimitWindow(
      { windowStartMs: start, requestCount: 14 },
      start + 10_000,
      rule,
    );
    expect(fifteenth.result.allowed).toBe(true);
    expect(fifteenth.result.currentCount).toBe(15);

    const sixteenth = evaluateRateLimitWindow(
      { windowStartMs: start, requestCount: 15 },
      start + 10_000,
      rule,
    );
    expect(sixteenth.result.allowed).toBe(false);
    expect(sixteenth.result.currentCount).toBe(16);
    expect(sixteenth.result.retryAfterSeconds).toBe(3590);
  });

  it("resets the counter once the 1-hour window has elapsed", () => {
    const rule = RATE_LIMIT_RULES.sessions_init; // 20 / 3600s
    const start = 1_700_000_000_000;

    const reset = evaluateRateLimitWindow(
      { windowStartMs: start, requestCount: 25 },
      start + 3_600_000,
      rule,
    );
    expect(reset.result.allowed).toBe(true);
    expect(reset.result.currentCount).toBe(1);
    expect(reset.result.retryAfterSeconds).toBe(0);
    expect(reset.nextWindowStartMs).toBe(start + 3_600_000);
  });
});
