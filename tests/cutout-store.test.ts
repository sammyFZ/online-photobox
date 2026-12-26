import { describe, expect, it, vi } from "vitest";
import {
  CutoutMemoryStore,
  type CapturedPoseMemory,
} from "@/lib/canvas/cutout-store";

function createMockBitmap(): ImageBitmap & { close: ReturnType<typeof vi.fn> } {
  return {
    width: 480,
    height: 360,
    close: vi.fn(),
  } as unknown as ImageBitmap & { close: ReturnType<typeof vi.fn> };
}

function createMockPose(
  poseIndex: number,
  options?: { clipCount?: number; hasTransparency?: boolean },
): {
  pose: CapturedPoseMemory;
  staticBitmap: ReturnType<typeof createMockBitmap>;
  clipBitmaps: ReturnType<typeof createMockBitmap>[];
} {
  const staticBitmap = createMockBitmap();
  const clipBitmaps = Array.from(
    { length: options?.clipCount ?? 3 },
    () => createMockBitmap(),
  );

  return {
    pose: {
      poseIndex,
      staticCutout: staticBitmap,
      clipCutouts: [...clipBitmaps],
      hasTransparency: options?.hasTransparency ?? true,
      capturedAt: Date.now(),
    },
    staticBitmap,
    clipBitmaps,
  };
}

describe("CutoutMemoryStore (ImageBitmap lifecycle & .close() guard)", () => {
  it("menyimpan pose secara terurut dan melacak status transparansi", () => {
    const store = new CutoutMemoryStore();
    const pose2 = createMockPose(2, { hasTransparency: false });
    const pose0 = createMockPose(0, { hasTransparency: true });

    store.setPose(pose2.pose);
    store.setPose(pose0.pose);

    expect(store.getPoseCount()).toBe(2);
    expect(store.getAllPoses().map((p) => p.poseIndex)).toEqual([0, 2]);
    expect(store.hasAnyTransparency()).toBe(true);
  });

  it("memanggil .close() pada seluruh ImageBitmap lama saat pose ditimpa (retake)", () => {
    const store = new CutoutMemoryStore();
    const first = createMockPose(0, { clipCount: 4 });
    const replacement = createMockPose(0, { clipCount: 4 });

    store.setPose(first.pose);
    store.setPose(replacement.pose);

    expect(first.staticBitmap.close).toHaveBeenCalledTimes(1);
    for (const clip of first.clipBitmaps) {
      expect(clip.close).toHaveBeenCalledTimes(1);
    }

    expect(replacement.staticBitmap.close).not.toHaveBeenCalled();
    expect(store.getPose(0)).toBe(replacement.pose);
  });

  it("memanggil .close() saat clearPose() dan clearAll()", () => {
    const store = new CutoutMemoryStore();
    const pose0 = createMockPose(0, { clipCount: 2 });
    const pose1 = createMockPose(1, { clipCount: 3 });

    store.setPose(pose0.pose);
    store.setPose(pose1.pose);

    store.clearPose(0);
    expect(pose0.staticBitmap.close).toHaveBeenCalledTimes(1);
    expect(pose0.clipBitmaps[0]?.close).toHaveBeenCalledTimes(1);
    expect(pose0.clipBitmaps[1]?.close).toHaveBeenCalledTimes(1);
    expect(store.getPose(0)).toBeUndefined();
    expect(store.getPoseCount()).toBe(1);

    store.clearAll();
    expect(pose1.staticBitmap.close).toHaveBeenCalledTimes(1);
    for (const clip of pose1.clipBitmaps) {
      expect(clip.close).toHaveBeenCalledTimes(1);
    }
    expect(store.getPoseCount()).toBe(0);
    expect(store.hasAnyTransparency()).toBe(false);
  });

  it("updateStaticCutout() hanya menutup staticCutout lama dan menjaga clipCutouts tetap utuh", () => {
    const store = new CutoutMemoryStore();
    const initial = createMockPose(0, { clipCount: 2, hasTransparency: false });
    const hdBitmap = createMockBitmap();

    store.setPose(initial.pose);
    const updated = store.updateStaticCutout(0, hdBitmap, true);

    expect(updated).toBe(true);
    expect(initial.staticBitmap.close).toHaveBeenCalledTimes(1);
    for (const clip of initial.clipBitmaps) {
      expect(clip.close).not.toHaveBeenCalled();
    }
    expect(hdBitmap.close).not.toHaveBeenCalled();
    expect(store.getPose(0)?.staticCutout).toBe(hdBitmap);
    expect(store.getPose(0)?.clipCutouts).toHaveLength(2);
    expect(store.getPose(0)?.hasTransparency).toBe(true);
  });

  it("updateStaticCutout() langsung menutup bitmap baru jika pose sudah tidak ada", () => {
    const store = new CutoutMemoryStore();
    const orphanBitmap = createMockBitmap();

    const updated = store.updateStaticCutout(3, orphanBitmap, true);

    expect(updated).toBe(false);
    expect(orphanBitmap.close).toHaveBeenCalledTimes(1);
    expect(store.getPoseCount()).toBe(0);
  });

  it("retake pose terakhir hanya menutup foto & seluruh clip GIF pose terakhir (pose terkunci tetap utuh)", () => {
    const store = new CutoutMemoryStore();
    const lockedPose0 = createMockPose(0, { clipCount: 3 });
    const oldPose1 = createMockPose(1, { clipCount: 4 });
    const newPose1 = createMockPose(1, { clipCount: 4 });

    store.setPose(lockedPose0.pose);
    store.setPose(oldPose1.pose);

    // Simulasikan handleRetakeLastPose(): clearPose(1) sebelum capture ulang pose 1
    store.clearPose(1);
    expect(oldPose1.staticBitmap.close).toHaveBeenCalledTimes(1);
    for (const clip of oldPose1.clipBitmaps) {
      expect(clip.close).toHaveBeenCalledTimes(1);
    }

    // Pose 0 yang terkunci tidak boleh tersentuh
    expect(lockedPose0.staticBitmap.close).not.toHaveBeenCalled();
    for (const clip of lockedPose0.clipBitmaps) {
      expect(clip.close).not.toHaveBeenCalled();
    }

    // Simpan hasil capture ulangan pose 1 (memakai klip GIF baru)
    store.setPose(newPose1.pose);
    expect(store.getPose(0)).toBe(lockedPose0.pose);
    expect(store.getPose(1)).toBe(newPose1.pose);
    expect(store.getPose(1)?.clipCutouts).toEqual(newPose1.clipBitmaps);
    expect(newPose1.staticBitmap.close).not.toHaveBeenCalled();
  });
});
