import type { CutoutMemoryStore } from "@/lib/canvas/cutout-store";
import {
  disposeSelfieSegmenter,
  initSelfieSegmenter,
  resetTemporalMaskHistory,
  segmentClipBitmapToCutout,
} from "@/lib/mediapipe/segmenter";

export interface ClipBatchOptions {
  poseCount: number;
  store: CutoutMemoryStore;
  isCancelled: () => boolean;
  onProgress?: (processedFrames: number, totalFrames: number) => void;
}

function closeNewBitmaps(
  candidates: ImageBitmap[],
  originals: readonly ImageBitmap[],
): void {
  const originalSet = new Set(originals);
  for (const bmp of candidates) {
    if (!originalSet.has(bmp)) {
      try {
        bmp.close();
      } catch {
        // Abaikan jika sudah ditutup
      }
    }
  }
}

/**
 * Opsi 1A-Batch: Memotong latar seluruh frame klip 10fps (`clipCutouts`) secara
 * berurutan menggunakan MediaPipe (GPU WebGL / CPU WASM fallback) di dalam modal
 * `HAPUS_LATAR_AI.EXE` agar latar Langkah 3 tampil juga di `highlight.gif` & `live-strip.gif`.
 *
 * - Dapat dibatalkan kapan saja lewat `isCancelled()` tanpa membocorkan `ImageBitmap`.
 * - Selalu memanggil `disposeSelfieSegmenter()` di `finally` untuk membebaskan RAM/GPU.
 */
export async function processClipCutoutsBatch(
  options: ClipBatchOptions,
): Promise<boolean> {
  const { poseCount, store, isCancelled, onProgress } = options;

  let totalFrames = 0;
  for (let i = 0; i < poseCount; i += 1) {
    totalFrames += store.getPose(i)?.clipCutouts.length ?? 0;
  }

  if (totalFrames === 0 || isCancelled()) {
    return false;
  }

  try {
    const segmenter = await initSelfieSegmenter();
    if (!segmenter || isCancelled()) {
      return false;
    }

    let processedFrames = 0;

    for (let poseIdx = 0; poseIdx < poseCount; poseIdx += 1) {
      if (isCancelled()) return false;

      const pose = store.getPose(poseIdx);
      if (!pose || pose.clipCutouts.length === 0) continue;

      resetTemporalMaskHistory();
      const originalFrames = [...pose.clipCutouts];
      const nextClips: ImageBitmap[] = [];

      for (let f = 0; f < originalFrames.length; f += 1) {
        if (isCancelled()) {
          closeNewBitmaps(nextClips, originalFrames);
          return false;
        }

        const sourceFrame = originalFrames[f]!;
        const cut = await segmentClipBitmapToCutout(sourceFrame);

        if (isCancelled()) {
          if (cut) {
            try {
              cut.close();
            } catch {
              // Abaikan
            }
          }
          closeNewBitmaps(nextClips, originalFrames);
          return false;
        }

        nextClips.push(cut ?? sourceFrame);
        processedFrames += 1;
        onProgress?.(processedFrames, totalFrames);

        // Yield singkat tiap 4 frame agar tombol "Lewati" & animasi modal tetap responsif
        if (processedFrames % 4 === 0) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        }
      }

      if (isCancelled()) {
        closeNewBitmaps(nextClips, originalFrames);
        return false;
      }

      store.updateClipCutouts(poseIdx, nextClips);
    }

    return true;
  } finally {
    disposeSelfieSegmenter();
  }
}
