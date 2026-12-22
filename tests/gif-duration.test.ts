import { describe, expect, it } from "vitest";
import {
  buildPingPongIndices,
  getGifSamplingConfig,
  MAX_GIF_DURATION_MS,
  SUPPORTED_POSE_COUNTS,
  validateGifDurations,
} from "@/lib/canvas/gif-duration";

describe("gif-duration", () => {
  it("matches the PRD 10 fps sampling table and keeps every GIF <= 5000 ms", () => {
    const expected = [
      { poses: 1, win: 2500, n: 25, hlFrames: 25, hlMs: 2500, lsFrames: 48, lsMs: 4800 },
      { poses: 2, win: 2000, n: 20, hlFrames: 40, hlMs: 4000, lsFrames: 38, lsMs: 3800 },
      { poses: 3, win: 1500, n: 15, hlFrames: 45, hlMs: 4500, lsFrames: 28, lsMs: 2800 },
      { poses: 4, win: 1200, n: 12, hlFrames: 48, hlMs: 4800, lsFrames: 22, lsMs: 2200 },
      { poses: 6, win: 800, n: 8, hlFrames: 48, hlMs: 4800, lsFrames: 14, lsMs: 1400 },
    ] as const;

    for (const item of expected) {
      const cfg = getGifSamplingConfig(item.poses);
      expect(cfg.recordWindowMs).toBe(item.win);
      expect(cfg.framesPerPose).toBe(item.n);
      expect(cfg.highlightFrameCount).toBe(item.hlFrames);
      expect(cfg.highlightDurationMs).toBe(item.hlMs);
      expect(cfg.liveStripFrameCount).toBe(item.lsFrames);
      expect(cfg.liveStripDurationMs).toBe(item.lsMs);
      expect(cfg.highlightDurationMs).toBeLessThanOrEqual(MAX_GIF_DURATION_MS);
      expect(cfg.liveStripDurationMs).toBeLessThanOrEqual(MAX_GIF_DURATION_MS);
      expect(validateGifDurations(cfg.highlightDurationMs, cfg.liveStripDurationMs)).toBe(true);
    }
  });

  it("builds correct ping-pong indices (2N - 2 frames for N >= 2)", () => {
    expect(buildPingPongIndices(0)).toEqual([]);
    expect(buildPingPongIndices(1)).toEqual([0]);
    expect(buildPingPongIndices(4)).toEqual([0, 1, 2, 3, 2, 1]);
    expect(buildPingPongIndices(8)).toHaveLength(14);
  });

  it("rejects unsupported pose counts and durations over 5000 ms", () => {
    expect(SUPPORTED_POSE_COUNTS).toEqual([1, 2, 3, 4, 6]);
    expect(() => getGifSamplingConfig(5)).toThrow(RangeError);
    expect(() => getGifSamplingConfig(9)).toThrow(RangeError);
    expect(validateGifDurations(5000, 5000)).toBe(true);
    expect(validateGifDurations(5001, 2000)).toBe(false);
    expect(validateGifDurations(2000, 5001)).toBe(false);
    expect(validateGifDurations(0, 2000)).toBe(false);
  });
});
