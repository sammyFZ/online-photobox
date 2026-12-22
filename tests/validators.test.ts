import { describe, expect, it } from "vitest";
import { createRoomSchema, roomCodeSchema } from "@/lib/validators/roomSchema";
import {
  backgroundIdSchema,
  initSessionSchema,
} from "@/lib/validators/sessionSchema";

describe("roomSchema", () => {
  it("accepts valid SNAP-XXXX room codes and normalizes casing", () => {
    expect(roomCodeSchema.parse("snap-7x9k")).toBe("SNAP-7X9K");
    expect(roomCodeSchema.safeParse("SNAP-01OI").success).toBe(false);
    expect(roomCodeSchema.safeParse("ROOM-ABCD").success).toBe(false);
  });

  it("validates createRoom defaults and bounds", () => {
    const parsed = createRoomSchema.parse({ guestToken: "guest-token-1234" });
    expect(parsed.gridCols).toBe(2);
    expect(parsed.gridRows).toBe(2);
    expect(parsed.frameStyle).toBe("classic-pink");

    expect(
      createRoomSchema.safeParse({
        guestToken: "guest-token-1234",
        gridCols: 3,
        gridRows: 2,
      }).success,
    ).toBe(false);
  });
});

describe("sessionSchema", () => {
  const validPayload = {
    mode: "solo" as const,
    gridCols: 2,
    gridRows: 3,
    frameStyle: "sakura-stripes" as const,
    backgroundId: "starry-night",
    poseCount: 6,
    highlightGifDurationMs: 4800,
    liveStripGifDurationMs: 1400,
    guestToken: "guest-token-1234",
  };

  it("accepts valid session payloads including 10 presets and #RRGGBB hex", () => {
    expect(initSessionSchema.safeParse(validPayload).success).toBe(true);
    expect(backgroundIdSchema.safeParse("#D41E6C").success).toBe(true);
    expect(backgroundIdSchema.safeParse("#fff").success).toBe(false);
    expect(backgroundIdSchema.safeParse("unknown-bg").success).toBe(false);
  });

  it("rejects mismatched poseCount, illegal frameStyle, and GIF > 5000 ms", () => {
    expect(
      initSessionSchema.safeParse({ ...validPayload, poseCount: 4 }).success,
    ).toBe(false);
    expect(
      initSessionSchema.safeParse({ ...validPayload, gridCols: 3, poseCount: 9 })
        .success,
    ).toBe(false);
    expect(
      initSessionSchema.safeParse({
        ...validPayload,
        frameStyle: "illegal-frame",
      }).success,
    ).toBe(false);
    expect(
      initSessionSchema.safeParse({
        ...validPayload,
        highlightGifDurationMs: 5001,
      }).success,
    ).toBe(false);
    expect(
      initSessionSchema.safeParse({
        ...validPayload,
        liveStripGifDurationMs: 5001,
      }).success,
    ).toBe(false);
  });
});
