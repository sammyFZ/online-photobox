import { describe, expect, it } from "vitest";
import {
  computeCoverCrop,
  computeDuoSlotRects,
} from "@/lib/canvas/duo-frame";
import {
  ALL_REALTIME_EVENTS,
  buildRoomChannelName,
} from "@/lib/realtime/room-channel";

describe("Batch 4B — duo-frame layout & Supabase Realtime contract", () => {
  it("membagi kanvas Duo 50/50 untuk Host kiri & Tamu kanan (default) dan menukarnya saat swapPositions = true", () => {
    const normal = computeDuoSlotRects(960, 720, false);
    expect(normal.dividerX).toBe(480);
    expect(normal.hostRect).toEqual({ x: 0, y: 0, width: 480, height: 720 });
    expect(normal.guestRect).toEqual({ x: 480, y: 0, width: 480, height: 720 });

    const swapped = computeDuoSlotRects(960, 720, true);
    expect(swapped.dividerX).toBe(480);
    expect(swapped.hostRect).toEqual({ x: 480, y: 0, width: 480, height: 720 });
    expect(swapped.guestRect).toEqual({ x: 0, y: 0, width: 480, height: 720 });
  });

  it("menangani lebar ganjil tanpa celah piksel antara slot kiri dan kanan", () => {
    const odd = computeDuoSlotRects(961, 720, false);
    expect(odd.hostRect.width + odd.guestRect.width).toBe(961);
    expect(odd.guestRect.x).toBe(odd.hostRect.width);
  });

  it("menghitung crop object-cover terpusat dan zoom scale dengan benar", () => {
    // Video 1280x960 (4:3) masuk ke slot separuh 480x720 (2:3 portrait)
    const crop1x = computeCoverCrop(1280, 960, 480, 720, 1);
    expect(crop1x.sh).toBeCloseTo(960, 3);
    expect(crop1x.sw).toBeCloseTo(640, 3); // 960 * (480 / 720) = 640
    expect(crop1x.sx).toBeCloseTo(320, 3);
    expect(crop1x.sy).toBeCloseTo(0, 3);

    // Zoom 1.6x memperkecil jendela crop sumber secara proporsional dan tetap terpusat
    const cropZoom = computeCoverCrop(1280, 960, 480, 720, 1.6);
    expect(cropZoom.sw).toBeCloseTo(400, 3);
    expect(cropZoom.sh).toBeCloseTo(600, 3);
    expect(cropZoom.sx).toBeCloseTo(440, 3);
    expect(cropZoom.sy).toBeCloseTo(180, 3);
  });

  it("mendaftarkan lengkap seluruh 10 event Supabase Realtime Broadcast & format channel baku", () => {
    expect(ALL_REALTIME_EVENTS).toHaveLength(10);
    expect(new Set(ALL_REALTIME_EVENTS)).toEqual(
      new Set([
        "ROOM_CONFIG_UPDATED",
        "PARTICIPANT_TRANSFORM",
        "SESSION_TIMER_SYNC",
        "COUNTDOWN_START",
        "POSE_CAPTURED",
        "STEP_CHANGED",
        "BACKGROUND_UPDATED",
        "PROCESSING_PROGRESS",
        "SESSION_COMPLETED",
        "SESSION_ABORTED",
      ]),
    );
    expect(
      buildRoomChannelName(" 7d9e1b4a-3c2d-4f1e-9a8b-1c2d3e4f5a6b "),
    ).toBe("photobox:room:7d9e1b4a-3c2d-4f1e-9a8b-1c2d3e4f5a6b");
  });
});
