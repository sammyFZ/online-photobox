import { describe, expect, it } from "vitest";
import {
  computeGridLayout,
  GRID_PRESETS,
  isValidGridDimensions,
  LIVE_STRIP_MAX_HEIGHT,
  LIVE_STRIP_MAX_WIDTH,
} from "@/lib/canvas/grid-layout";

describe("grid-layout", () => {
  it("computes exact strip.png and live-strip.gif dimensions matching PRD v1.3", () => {
    const expected = [
      { cols: 1, rows: 1, w: 1056, h: 956, lw: 440, lh: 398, poses: 1 },
      { cols: 1, rows: 2, w: 1056, h: 1704, lw: 440, lh: 710, poses: 2 },
      { cols: 1, rows: 3, w: 1056, h: 2452, lw: 310, lh: 720, poses: 3 },
      { cols: 2, rows: 1, w: 1244, h: 656, lw: 440, lh: 232, poses: 2 },
      { cols: 2, rows: 2, w: 1244, h: 1104, lw: 440, lh: 390, poses: 4 },
      { cols: 2, rows: 3, w: 1244, h: 1552, lw: 440, lh: 549, poses: 6 },
    ] as const;

    expect(GRID_PRESETS).toHaveLength(6);

    for (const item of expected) {
      const layout = computeGridLayout(item.cols, item.rows);
      expect(layout.poseCount).toBe(item.poses);
      expect(layout.canvasWidth).toBe(item.w);
      expect(layout.canvasHeight).toBe(item.h);
      expect(layout.liveStrip.width).toBe(item.lw);
      expect(layout.liveStrip.height).toBe(item.lh);
      expect(layout.liveStrip.width).toBeLessThanOrEqual(LIVE_STRIP_MAX_WIDTH);
      expect(layout.liveStrip.height).toBeLessThanOrEqual(LIVE_STRIP_MAX_HEIGHT);
      expect(layout.slots).toHaveLength(item.poses);
    }
  });

  it("orders slots in strict row-major order without overlap", () => {
    const layout = computeGridLayout(2, 3);
    expect(layout.slots.map((s) => `${s.index}:${s.row},${s.col}`)).toEqual([
      "0:0,0",
      "1:0,1",
      "2:1,0",
      "3:1,1",
      "4:2,0",
      "5:2,1",
    ]);

    const first = layout.slots[0]!;
    const second = layout.slots[1]!;
    const third = layout.slots[2]!;
    expect(first.x).toBe(48);
    expect(first.y).toBe(48);
    expect(second.x).toBe(first.x + first.width + 28);
    expect(third.y).toBe(first.y + first.height + 28);
  });

  it("rejects out-of-range or non-integer grid dimensions", () => {
    expect(isValidGridDimensions(0, 1)).toBe(false);
    expect(isValidGridDimensions(3, 2)).toBe(false);
    expect(isValidGridDimensions(2, 4)).toBe(false);
    expect(isValidGridDimensions(1.5, 2)).toBe(false);
    expect(() => computeGridLayout(3, 3)).toThrow(RangeError);
    expect(() => computeGridLayout(0, 1)).toThrow(RangeError);
  });
});
