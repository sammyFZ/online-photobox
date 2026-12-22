export const GIF_FPS = 10;
export const GIF_FRAME_DELAY_MS = 100;
export const MAX_GIF_DURATION_MS = 5000;
export const MAX_GIF_BYTES = 6 * 1024 * 1024;
export const MAX_STRIP_PNG_BYTES = 8 * 1024 * 1024;

export const CLIP_FRAME_WIDTH = 480;
export const CLIP_FRAME_HEIGHT = 360;

export interface GifSamplingConfig {
  poseCount: number;
  recordWindowMs: number;
  framesPerPose: number;
  frameDelayMs: number;
  highlightFrameCount: number;
  highlightDurationMs: number;
  liveStripFrameCount: number;
  liveStripDurationMs: number;
}

const RECORD_WINDOW_BY_POSE_COUNT: Readonly<Record<number, number>> = {
  1: 2500,
  2: 2000,
  3: 1500,
  4: 1200,
  6: 800,
};

export const SUPPORTED_POSE_COUNTS = [1, 2, 3, 4, 6] as const;

/**
 * Menghasilkan urutan indeks pola ping-pong (boomerang):
 * [0, 1, ..., N-1, N-2, ..., 1] (total 2N - 2 frame untuk N >= 2).
 */
export function buildPingPongIndices(frameCount: number): number[] {
  if (!Number.isInteger(frameCount) || frameCount <= 0) {
    return [];
  }
  if (frameCount === 1) {
    return [0];
  }

  const forward: number[] = [];
  for (let i = 0; i < frameCount; i += 1) {
    forward.push(i);
  }
  const backward: number[] = [];
  for (let i = frameCount - 2; i >= 1; i -= 1) {
    backward.push(i);
  }

  return [...forward, ...backward];
}

/**
 * Menghitung parameter sampling 10 fps untuk highlight.gif (berurutan)
 * dan live-strip.gif (ping-pong) agar selalu <= 5000 ms.
 */
export function getGifSamplingConfig(poseCount: number): GifSamplingConfig {
  const recordWindowMs = RECORD_WINDOW_BY_POSE_COUNT[poseCount];
  if (recordWindowMs === undefined) {
    throw new RangeError(
      `Jumlah pose tidak didukung: ${poseCount}. Gunakan 1, 2, 3, 4, atau 6 pose.`,
    );
  }

  const framesPerPose = Math.round(recordWindowMs / GIF_FRAME_DELAY_MS);
  const highlightFrameCount = poseCount * framesPerPose;
  const liveStripFrameCount = buildPingPongIndices(framesPerPose).length;

  return {
    poseCount,
    recordWindowMs,
    framesPerPose,
    frameDelayMs: GIF_FRAME_DELAY_MS,
    highlightFrameCount,
    highlightDurationMs: highlightFrameCount * GIF_FRAME_DELAY_MS,
    liveStripFrameCount,
    liveStripDurationMs: liveStripFrameCount * GIF_FRAME_DELAY_MS,
  };
}

export function isValidGifDuration(durationMs: number): boolean {
  return (
    Number.isInteger(durationMs) &&
    durationMs > 0 &&
    durationMs <= MAX_GIF_DURATION_MS
  );
}

export function validateGifDurations(
  highlightDurationMs: number,
  liveStripDurationMs: number,
): boolean {
  return (
    isValidGifDuration(highlightDurationMs) &&
    isValidGifDuration(liveStripDurationMs)
  );
}
