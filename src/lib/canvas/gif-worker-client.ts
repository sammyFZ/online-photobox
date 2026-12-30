/**
 * Klien Promise untuk memanggil `src/workers/gif-encoder.worker.ts` secara aman.
 * Mendukung progress real-time, zero-copy ArrayBuffer transfer, dan terminasi bersih.
 */

import type {
  EncodeGifJob,
  GifWorkerOutgoingMessage,
} from "@/workers/gif-encoder.worker";
import type { GifFramePayload } from "./compositor";
import { MAX_GIF_DURATION_MS } from "./gif-duration";

export interface EncodedGifResult {
  blob: Blob;
  durationMs: number;
  byteLength: number;
}

export class GifWorkerClient {
  private worker: Worker | null = null;
  private readonly pendingAbortHandlers = new Map<string, (err: Error) => void>();

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(
        new URL("../../workers/gif-encoder.worker.ts", import.meta.url),
        { type: "module" },
      );
    }
    return this.worker;
  }

  encodeGif(
    label: "highlight" | "live-strip",
    payload: GifFramePayload,
    onProgress?: (percent: number) => void,
  ): Promise<EncodedGifResult> {
    if (payload.durationMs > MAX_GIF_DURATION_MS) {
      return Promise.reject(
        new Error(
          `Durasi ${label}.gif (${payload.durationMs} ms) melebihi batas ${MAX_GIF_DURATION_MS} ms.`,
        ),
      );
    }

    const worker = this.getWorker();
    const jobId = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    // Zero-copy transfer langsung bila Uint8ClampedArray memiliki ArrayBuffer penuh sendiri
    const seenBuffers = new Set<ArrayBuffer>();
    const frameBuffers: ArrayBuffer[] = payload.frames.map((frame) => {
      if (
        frame.buffer instanceof ArrayBuffer &&
        frame.byteOffset === 0 &&
        frame.byteLength === frame.buffer.byteLength &&
        !seenBuffers.has(frame.buffer)
      ) {
        seenBuffers.add(frame.buffer);
        return frame.buffer;
      }
      const buf = new ArrayBuffer(frame.byteLength);
      new Uint8Array(buf).set(frame);
      seenBuffers.add(buf);
      return buf;
    });

    return new Promise<EncodedGifResult>((resolve, reject) => {
      const cleanup = () => {
        this.pendingAbortHandlers.delete(jobId);
        worker.removeEventListener("message", handleMessage);
        worker.removeEventListener("error", handleError);
      };

      const handleMessage = (event: MessageEvent<GifWorkerOutgoingMessage>) => {
        const msg = event.data;
        if (msg.id !== jobId) return;

        if (msg.type === "progress") {
          onProgress?.(msg.percent);
          return;
        }

        cleanup();

        if (msg.type === "error") {
          reject(new Error(msg.message));
          return;
        }

        const blob = new Blob([msg.buffer], { type: "image/gif" });
        resolve({
          blob,
          durationMs: msg.durationMs,
          byteLength: msg.byteLength,
        });
      };

      const handleError = (event: ErrorEvent) => {
        cleanup();
        reject(new Error(event.message || "Terjadi error pada GIF Web Worker."));
      };

      this.pendingAbortHandlers.set(jobId, (abortErr: Error) => {
        cleanup();
        reject(abortErr);
      });

      worker.addEventListener("message", handleMessage);
      worker.addEventListener("error", handleError);

      const job: EncodeGifJob = {
        id: jobId,
        label,
        width: payload.width,
        height: payload.height,
        delayMs: payload.delayMs,
        frames: frameBuffers,
        maxColors: 128,
      };

      worker.postMessage(job, frameBuffers);
    });
  }

  terminate(): void {
    const abortError = new Error("Proses encoding GIF dibatalkan.");
    const handlers = Array.from(this.pendingAbortHandlers.values());
    this.pendingAbortHandlers.clear();
    for (const abort of handlers) {
      abort(abortError);
    }

    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
