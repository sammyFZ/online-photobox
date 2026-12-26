import { describe, expect, it, vi } from "vitest";
import {
  BOOTH_FILTERS,
  drawFrameBasePattern,
  formatSessionTimer,
  formatStripDateLabel,
  getFilterCssString,
} from "@/lib/canvas/compositor";
import { FRAME_STYLE_IDS } from "@/lib/canvas/frame-styles";
import {
  getGifSamplingConfig,
  MAX_GIF_DURATION_MS,
  validateGifDurations,
} from "@/lib/canvas/gif-duration";
import { GRID_PRESETS } from "@/lib/canvas/grid-layout";

describe("Compositor helpers & SessionTimer", () => {
  it("memetakan seluruh 4 filter warna DuoSnap ke string CSS valid", () => {
    expect(BOOTH_FILTERS).toHaveLength(4);
    expect(getFilterCssString("normal")).toBe("none");
    expect(getFilterCssString("bw")).toContain("grayscale");
    expect(getFilterCssString("warm-vintage")).toContain("sepia");
    expect(getFilterCssString("soft-pastel")).toContain("saturate");
  });

  it("memformat tanggal strip & timer sesi 05:00 secara konsisten", () => {
    const sampleDate = new Date(2026, 3, 5); // 5 April 2026
    expect(formatStripDateLabel(sampleDate)).toBe("05.04.2026");

    expect(formatSessionTimer(300)).toBe("05:00");
    expect(formatSessionTimer(59)).toBe("00:59");
    expect(formatSessionTimer(0)).toBe("00:00");
    expect(formatSessionTimer(-12)).toBe("00:00");
  });

  it("menggambar pola dasar bingkai untuk seluruh 6 template tanpa error", () => {
    const mockCtx = {
      fillStyle: "",
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
    } as unknown as CanvasRenderingContext2D;

    for (const styleId of FRAME_STYLE_IDS) {
      expect(() => drawFrameBasePattern(mockCtx, 600, 800, styleId)).not.toThrow();
    }
  });

  it("menjamin semua grid 1x1..2x3 menghasilkan durasi Dual-GIF <= 5000 ms", () => {
    for (const preset of GRID_PRESETS) {
      const config = getGifSamplingConfig(preset.poseCount);
      expect(config.highlightDurationMs).toBeLessThanOrEqual(MAX_GIF_DURATION_MS);
      expect(config.liveStripDurationMs).toBeLessThanOrEqual(MAX_GIF_DURATION_MS);
      expect(
        validateGifDurations(
          config.highlightDurationMs,
          config.liveStripDurationMs,
        ),
      ).toBe(true);
    }
  });
});
