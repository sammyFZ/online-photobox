import { describe, expect, it } from "vitest";
import { refineAlphaMaskBuffer } from "@/lib/mediapipe/segmenter";

describe("refineAlphaMaskBuffer (MediaPipe multiclass & smoothstep smoothing)", () => {
  it("membalik skor background pada mode multiclass (isBackgroundConfidence = true)", () => {
    // 0.05 = yakin foreground, 0.95 = yakin background, 0.43 = tengah transisi (fg = 0.57)
    const confidence = new Float32Array([0.05, 0.95, 0.43]);
    const outRgba = new Uint8ClampedArray(confidence.length * 4);

    const alphaHistory = refineAlphaMaskBuffer({
      confidence,
      isBackgroundConfidence: true,
      outRgba,
      prevAlpha: null,
      options: { lowThreshold: 0.38, highThreshold: 0.76, smoothing: 0.28 },
    });

    // Pixel 0: fg=0.95 >= 0.76 -> opaque (255)
    expect(alphaHistory[0]).toBe(1);
    expect(outRgba[3]).toBe(255);
    // Pixel 1: fg=0.05 <= 0.38 -> transparan (0)
    expect(alphaHistory[1]).toBe(0);
    expect(outRgba[7]).toBe(0);
    // Pixel 2: fg=0.57 (t=0.5) -> smoothstep(0.5) = 0.5 -> ~127-128 (toleransi presisi Float32)
    expect(alphaHistory[2]).toBeCloseTo(0.5, 4);
    expect(outRgba[11]).toBeGreaterThanOrEqual(127);
    expect(outRgba[11]).toBeLessThanOrEqual(128);
    // Channel RGB masker harus selalu putih (255)
    expect([outRgba[0], outRgba[1], outRgba[2]]).toEqual([255, 255, 255]);
  });

  it("menerapkan kurva smoothstep halo-trim di area threshold", () => {
    // fg: 0.38 (bawah), 0.475 (t=0.25 -> 0.15625), 0.665 (t=0.75 -> 0.84375), 0.76 (atas)
    const confidence = new Float32Array([0.38, 0.475, 0.665, 0.76]);
    const outRgba = new Uint8ClampedArray(confidence.length * 4);

    const alphaHistory = refineAlphaMaskBuffer({
      confidence,
      isBackgroundConfidence: false,
      outRgba,
      prevAlpha: null,
      options: { lowThreshold: 0.38, highThreshold: 0.76, smoothing: 0.28 },
    });

    expect(alphaHistory[0]).toBe(0);
    expect(alphaHistory[1]).toBeCloseTo(0.15625, 4);
    expect(alphaHistory[2]).toBeCloseTo(0.84375, 4);
    expect(alphaHistory[3]).toBe(1);
  });

  it("mengurangi lonjakan antar-frame dengan temporal smoothing dan melakukan clamping 0..255", () => {
    const outRgba = new Uint8ClampedArray(8);
    const frame1 = new Float32Array([0.0, 1.5]); // nilai > 1 harus ter-clamp ke 1
    const prev = refineAlphaMaskBuffer({
      confidence: frame1,
      isBackgroundConfidence: false,
      outRgba,
      prevAlpha: null,
      options: { lowThreshold: 0.38, highThreshold: 0.76, smoothing: 0.28 },
    });

    expect(prev[0]).toBe(0);
    expect(prev[1]).toBe(1);
    expect(outRgba[7]).toBe(255);

    // Lonjakan tiba-tiba pada pixel 0 (0 -> 1) dan pixel 1 (1 -> -0.5)
    const frame2 = new Float32Array([1.0, -0.5]);
    const next = refineAlphaMaskBuffer({
      confidence: frame2,
      isBackgroundConfidence: false,
      outRgba,
      prevAlpha: prev,
      options: { lowThreshold: 0.38, highThreshold: 0.76, smoothing: 0.28 },
    });

    // smoothed = prev * 0.28 + raw * 0.72
    expect(next[0]).toBeCloseTo(0.72, 4);
    expect(outRgba[3]).toBe(Math.round(0.72 * 255));
    expect(next[1]).toBeCloseTo(0.28, 4);
    expect(outRgba[7]).toBe(Math.round(0.28 * 255));
  });
});
