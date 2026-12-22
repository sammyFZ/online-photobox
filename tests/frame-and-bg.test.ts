import { describe, expect, it, vi } from "vitest";
import {
  BACKGROUND_PRESET_IDS,
  BACKGROUND_PRESETS,
  type Canvas2DFillContext,
  drawBackgroundToCanvas,
  isValidBackgroundId,
  isValidHexColor,
} from "@/lib/canvas/backgrounds";
import {
  FRAME_STYLE_IDS,
  FRAME_STYLES,
  getAllFrameGridCombinations,
  getFrameStylesByCategory,
  isFrameStyleId,
} from "@/lib/canvas/frame-styles";

function createMockCanvasCtx(): Canvas2DFillContext {
  return {
    fillStyle: "",
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
  };
}

describe("frame-styles", () => {
  it("keeps the 6 unique template IDs synced with the SQL schema", () => {
    expect(FRAME_STYLE_IDS).toEqual([
      "classic-pink",
      "y2k-checkered",
      "sakura-stripes",
      "arcade-gold",
      "mint-soda",
      "minimal-berry",
    ]);
    expect(new Set(FRAME_STYLES.map((f) => f.id)).size).toBe(6);

    for (const style of FRAME_STYLES) {
      expect(style.assetPath).toBe(`/frames/${style.id}.svg`);
      expect(isFrameStyleId(style.id)).toBe(true);
    }

    expect(isFrameStyleId("unknown-frame")).toBe(false);
  });

  it("filters by category and builds all 36 grid x frame combinations", () => {
    expect(getFrameStylesByCategory("Semua")).toHaveLength(6);
    expect(getFrameStylesByCategory("Sakura")).toHaveLength(2);
    expect(getFrameStylesByCategory("Retro")).toHaveLength(2);
    expect(getFrameStylesByCategory("Minimalis")).toHaveLength(2);

    const combinations = getAllFrameGridCombinations();
    expect(combinations).toHaveLength(36);
    expect(new Set(combinations.map((c) => c.key)).size).toBe(36);
  });
});

describe("backgrounds", () => {
  it("keeps 5 motif + 5 solid unique presets synced with the SQL schema", () => {
    expect(BACKGROUND_PRESET_IDS).toEqual([
      "sakura-dots",
      "checker-pink",
      "arcade-grid",
      "starry-night",
      "sunset-sky",
      "butter-yellow",
      "fresh-mint",
      "sakura-pink",
      "soft-sakura",
      "studio-white",
    ]);
    expect(new Set(BACKGROUND_PRESETS.map((b) => b.id)).size).toBe(10);
    expect(BACKGROUND_PRESETS.filter((b) => b.category === "motif")).toHaveLength(5);
    expect(BACKGROUND_PRESETS.filter((b) => b.category === "solid")).toHaveLength(5);
  });

  it("validates preset IDs and custom #RRGGBB hex colors", () => {
    expect(isValidBackgroundId("sakura-dots")).toBe(true);
    expect(isValidBackgroundId("#FF9EC4")).toBe(true);
    expect(isValidHexColor("#d41e6c")).toBe(true);
    expect(isValidHexColor("#FFF")).toBe(false);
    expect(isValidBackgroundId("not-a-bg")).toBe(false);
  });

  it("renders all 10 presets and custom hex colors without errors", () => {
    for (const id of [...BACKGROUND_PRESET_IDS, "#D41E6C"]) {
      const ctx = createMockCanvasCtx();
      drawBackgroundToCanvas(ctx, 120, 90, id);
      expect(ctx.fillRect).toHaveBeenCalled();
    }

    const badCtx = createMockCanvasCtx();
    expect(() => drawBackgroundToCanvas(badCtx, 120, 90, "illegal")).toThrow(
      RangeError,
    );
  });
});
