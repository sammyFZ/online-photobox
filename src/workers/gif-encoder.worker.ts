/// <reference lib="webworker" />

/**
 * Web Worker khusus Dual-GIF Encoding (`highlight.gif` & `live-strip.gif`).
 *
 * Aturan Keras DuoSnap (AGENTS.md §5):
 * - Proses `gifenc` WAJIB berjalan di luar main thread agar UI animasi tidak freeze.
 * - Durasi setiap GIF WAJIB <= 5000 ms (`MAX_GIF_DURATION_MS`).
 * - Ukuran hasil WAJIB <= 6 MB (`MAX_GIF_BYTES`).
 */

import { GIFEncoder, applyPalette, quantize } from "gifenc";
import {
  MAX_GIF_BYTES,
  MAX_GIF_DURATION_MS,
} from "../lib/canvas/gif-duration";

export interface EncodeGifJob {
  id: string;
  label: "highlight" | "live-strip";
  width: number;
  height: number;
  delayMs: number;
  /** Daftar frame RGBA mentah (length = width * height * 4) */
  frames: ArrayBuffer[];
  /** Jumlah warna maksimum palet GIF (default 128 agar tajam & ringan < 6 MB) */
  maxColors?: number;
}

export type GifWorkerOutgoingMessage =
  | {
      type: "progress";
      id: string;
      label: "highlight" | "live-strip";
      percent: number;
    }
  | {
      type: "done";
      id: string;
      label: "highlight" | "live-strip";
      durationMs: number;
      byteLength: number;
      buffer: ArrayBuffer;
    }
  | {
      type: "error";
      id: string;
      label: "highlight" | "live-strip";
      message: string;
    };

function encodeGifWithPaletteSize(
  job: EncodeGifJob,
  maxColors: number,
  onProgress: (percent: number) => void,
): Uint8Array {
  const gif = GIFEncoder();
  const totalFrames = job.frames.length;

  for (let i = 0; i < totalFrames; i += 1) {
    const frameBuf = job.frames[i];
    if (!frameBuf) continue;
    const rgba = new Uint8Array(frameBuf);
    const palette = quantize(rgba, maxColors, { format: "rgb565" });
    const indexed = applyPalette(rgba, palette, "rgb565");

    gif.writeFrame(indexed, job.width, job.height, {
      palette,
      delay: job.delayMs,
      repeat: 0, // Loop tak terbatas
    });

    const pct = Math.round(((i + 1) / totalFrames) * 100);
    onProgress(pct);
  }

  gif.finish();
  return gif.bytes();
}

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.onmessage = (event: MessageEvent<EncodeGifJob>) => {
  const job = event.data;

  try {
    if (!job.frames || job.frames.length === 0) {
      throw new Error("Tidak ada frame untuk di-encode menjadi GIF.");
    }

    const totalDurationMs = job.frames.length * job.delayMs;
    if (totalDurationMs > MAX_GIF_DURATION_MS) {
      throw new Error(
        `Durasi ${job.label}.gif (${totalDurationMs} ms) melebihi batas keras ${MAX_GIF_DURATION_MS} ms.`,
      );
    }

    const initialColors = Math.min(256, Math.max(32, job.maxColors ?? 128));
    let bytes = encodeGifWithPaletteSize(job, initialColors, (percent) => {
      const progressMsg: GifWorkerOutgoingMessage = {
        type: "progress",
        id: job.id,
        label: job.label,
        percent,
      };
      workerScope.postMessage(progressMsg);
    });

    // Jika mendekati / melewati 6 MB, otomatis turunkan palet warna ke 64 warna
    if (bytes.byteLength > MAX_GIF_BYTES && initialColors > 64) {
      bytes = encodeGifWithPaletteSize(job, 64, (percent) => {
        const progressMsg: GifWorkerOutgoingMessage = {
          type: "progress",
          id: job.id,
          label: job.label,
          percent,
        };
        workerScope.postMessage(progressMsg);
      });
    }

    if (bytes.byteLength > MAX_GIF_BYTES) {
      throw new Error(
        `Ukuran ${job.label}.gif melebihi batas 6 MB (${(bytes.byteLength / 1024 / 1024).toFixed(2)} MB).`,
      );
    }

    // Salin ke ArrayBuffer bersih agar transferable tanpa offset
    const outputBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(outputBuffer).set(bytes);

    const doneMsg: GifWorkerOutgoingMessage = {
      type: "done",
      id: job.id,
      label: job.label,
      durationMs: totalDurationMs,
      byteLength: outputBuffer.byteLength,
      buffer: outputBuffer,
    };
    workerScope.postMessage(doneMsg, [outputBuffer]);
  } catch (error) {
    const errMsg: GifWorkerOutgoingMessage = {
      type: "error",
      id: job.id,
      label: job.label,
      message:
        error instanceof Error
          ? error.message
          : "Gagal melakukan encoding GIF.",
    };
    workerScope.postMessage(errMsg);
  }
};
