import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CutoutMemoryStore } from "@/lib/canvas/cutout-store";
import {
  SUPPORTED_POSE_COUNTS,
  getGifSamplingConfig,
} from "@/lib/canvas/gif-duration";
import { GifWorkerClient } from "@/lib/canvas/gif-worker-client";

const segmenterMocks = vi.hoisted(() => ({
  initSelfieSegmenter: vi.fn(),
  resetTemporalMaskHistory: vi.fn(),
  segmentClipBitmapToCutout: vi.fn(),
  disposeSelfieSegmenter: vi.fn(),
}));

vi.mock("@/lib/mediapipe/segmenter", () => segmenterMocks);

import { processClipCutoutsBatch } from "@/lib/mediapipe/clip-batch";

function createFakeBitmap(label: string) {
  const close = vi.fn();
  return {
    width: 480,
    height: 360,
    close,
    _label: label,
  } as unknown as ImageBitmap & { close: ReturnType<typeof vi.fn>; _label: string };
}

describe("Audit Batch Fix 2 — Memory, Dual-GIF Timing, & Clip Cutout Batch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ensures exact setTimeout clipStartDelayMs triggers inside 5s countdown for all grids including 2x3", () => {
    const COUNTDOWN_MS = 5000;
    for (const poseCount of SUPPORTED_POSE_COUNTS) {
      const cfg = getGifSamplingConfig(poseCount);
      const clipStartDelayMs = Math.max(0, COUNTDOWN_MS - cfg.recordWindowMs);
      expect(clipStartDelayMs).toBeLessThan(COUNTDOWN_MS);
      expect(COUNTDOWN_MS - clipStartDelayMs).toBe(cfg.recordWindowMs);
    }
    // Khusus 2x3 (6 pose): recordWindowMs = 800 -> mulai tepat di t = 4200ms (bukan gagal seperti sebelumnya)
    const cfg2x3 = getGifSamplingConfig(6);
    expect(5000 - cfg2x3.recordWindowMs).toBe(4200);
  });

  it("CutoutMemoryStore.areAllPosesTransparent detects partial skip and updateClipCutouts closes old bitmaps safely", () => {
    const store = new CutoutMemoryStore();
    const s0 = createFakeBitmap("s0");
    const c0a = createFakeBitmap("c0a");
    const c0b = createFakeBitmap("c0b");
    const s1 = createFakeBitmap("s1");
    const c1a = createFakeBitmap("c1a");

    store.setPose({
      poseIndex: 0,
      staticCutout: s0,
      clipCutouts: [c0a, c0b],
      hasTransparency: true,
      capturedAt: 1,
    });
    store.setPose({
      poseIndex: 1,
      staticCutout: s1,
      clipCutouts: [c1a],
      hasTransparency: false,
      capturedAt: 2,
    });

    // Pose 0 transparan, Pose 1 belum -> hasAnyTransparency true tapi areAllPosesTransparent false
    expect(store.hasAnyTransparency()).toBe(true);
    expect(store.areAllPosesTransparent(2)).toBe(false);

    // Update klip pose 0: c0a diganti newC0a, c0b dipertahankan (fallback) -> hanya c0a ditutup!
    const newC0a = createFakeBitmap("newC0a");
    expect(store.updateClipCutouts(0, [newC0a, c0b])).toBe(true);
    expect(c0a.close).toHaveBeenCalledTimes(1);
    expect(c0b.close).not.toHaveBeenCalled();

    // Update klip pada pose yang tidak ada -> seluruh bitmap baru langsung ditutup
    const orphan = createFakeBitmap("orphan");
    expect(store.updateClipCutouts(9, [orphan])).toBe(false);
    expect(orphan.close).toHaveBeenCalledTimes(1);

    // Setelah pose 1 jadi transparan -> areAllPosesTransparent true
    const hdS1 = createFakeBitmap("hdS1");
    store.updateStaticCutout(1, hdS1, true);
    expect(store.areAllPosesTransparent(2)).toBe(true);

    store.clearAll();
  });

  it("processClipCutoutsBatch segments all clip frames, resets temporal mask per pose, and always disposes MediaPipe", async () => {
    const store = new CutoutMemoryStore();
    const orig0 = createFakeBitmap("orig0");
    const orig1 = createFakeBitmap("orig1");
    const cut0 = createFakeBitmap("cut0");
    const cut1 = createFakeBitmap("cut1");

    store.setPose({
      poseIndex: 0,
      staticCutout: createFakeBitmap("s0"),
      clipCutouts: [orig0],
      hasTransparency: true,
      capturedAt: 1,
    });
    store.setPose({
      poseIndex: 1,
      staticCutout: createFakeBitmap("s1"),
      clipCutouts: [orig1],
      hasTransparency: true,
      capturedAt: 2,
    });

    segmenterMocks.initSelfieSegmenter.mockResolvedValueOnce({ close: vi.fn() });
    segmenterMocks.segmentClipBitmapToCutout
      .mockResolvedValueOnce(cut0)
      .mockResolvedValueOnce(cut1);

    const progressCalls: [number, number][] = [];
    const ok = await processClipCutoutsBatch({
      poseCount: 2,
      store,
      isCancelled: () => false,
      onProgress: (done, total) => progressCalls.push([done, total]),
    });

    expect(ok).toBe(true);
    expect(segmenterMocks.resetTemporalMaskHistory).toHaveBeenCalledTimes(2);
    expect(segmenterMocks.disposeSelfieSegmenter).toHaveBeenCalledTimes(1);
    expect(progressCalls).toEqual([
      [1, 2],
      [2, 2],
    ]);
    expect(orig0.close).toHaveBeenCalledTimes(1);
    expect(orig1.close).toHaveBeenCalledTimes(1);
    expect(store.getPose(0)?.clipCutouts).toEqual([cut0]);
    expect(store.getPose(1)?.clipCutouts).toEqual([cut1]);
  });

  it("processClipCutoutsBatch cleans up newly created bitmaps when cancelled mid-batch", async () => {
    const store = new CutoutMemoryStore();
    const orig0 = createFakeBitmap("orig0");
    const orig1 = createFakeBitmap("orig1");
    const cut0 = createFakeBitmap("cut0");

    store.setPose({
      poseIndex: 0,
      staticCutout: createFakeBitmap("s0"),
      clipCutouts: [orig0, orig1],
      hasTransparency: true,
      capturedAt: 1,
    });

    let cancelled = false;
    segmenterMocks.initSelfieSegmenter.mockResolvedValueOnce({ close: vi.fn() });
    segmenterMocks.segmentClipBitmapToCutout.mockImplementationOnce(async () => {
      cancelled = true;
      return cut0;
    });

    const ok = await processClipCutoutsBatch({
      poseCount: 1,
      store,
      isCancelled: () => cancelled,
    });

    expect(ok).toBe(false);
    expect(cut0.close).toHaveBeenCalledTimes(1);
    expect(orig0.close).not.toHaveBeenCalled();
    expect(segmenterMocks.disposeSelfieSegmenter).toHaveBeenCalledTimes(1);
  });

  it("GifWorkerClient.terminate() rejects active encoding promises cleanly instead of hanging", async () => {
    const terminateMock = vi.fn();
    class FakeWorker {
      addEventListener = vi.fn();
      removeEventListener = vi.fn();
      postMessage = vi.fn();
      terminate = terminateMock;
    }
    vi.stubGlobal("Worker", FakeWorker);

    const client = new GifWorkerClient();
    const pendingPromise = client.encodeGif("highlight", {
      width: 2,
      height: 2,
      delayMs: 100,
      durationMs: 100,
      frames: [new Uint8ClampedArray(16)],
    });

    client.terminate();

    await expect(pendingPromise).rejects.toThrow("dibatalkan");
    expect(terminateMock).toHaveBeenCalledTimes(1);
  });
});
