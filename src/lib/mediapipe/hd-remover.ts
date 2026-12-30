/**
 * Klien Web Worker untuk AI HD Background Removal (`@imgly/background-removal`).
 *
 * Fitur utama:
 * - Inferensi ONNX/WASM berjalan 100% di Web Worker terpisah (`bg-removal.worker.ts`),
 *   sehingga main thread tetap 60fps responsif (tombol Lewati, ×, & animasi cut-scene mulus).
 * - `abortHdRemovalWorker()` langsung memanggil `worker.terminate()` (< 10ms).
 * - Otomatis fallback `isnet_fp16` -> `isnet_quint8` di dalam worker.
 */

import type {
  BgRemovalModelName,
  BgRemovalWorkerRequest,
  BgRemovalWorkerResponse,
} from "@/workers/bg-removal.worker";

export type HdRemoverStatus = "idle" | "loading" | "ready" | "unavailable";
export type HdModelName = BgRemovalModelName;

export interface HdRemovalProgressInfo {
  phase: "download" | "compute";
  /** Progres ter-normalisasi 0..1 */
  ratio: number;
}

interface PendingWorkerJob {
  resolve: (buffer: ArrayBuffer | null) => void;
  onProgress?: (info: HdRemovalProgressInfo) => void;
}

let workerInstance: Worker | null = null;
let status: HdRemoverStatus = "idle";
let activeModel: HdModelName = "isnet_fp16";
const pendingJobs = new Map<string, PendingWorkerJob>();

export function getHdRemoverStatus(): HdRemoverStatus {
  return status;
}

export function getActiveHdModelName(): HdModelName {
  return activeModel;
}

function getOrCreateWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return null;
  }

  if (workerInstance) {
    return workerInstance;
  }

  try {
    const worker = new Worker(
      new URL("../../workers/bg-removal.worker.ts", import.meta.url),
      { type: "module" },
    );

    worker.onmessage = (event: MessageEvent<BgRemovalWorkerResponse>) => {
      const msg = event.data;
      const pending = pendingJobs.get(msg.id);
      if (!pending) return;

      if (msg.type === "progress") {
        pending.onProgress?.({ phase: msg.phase, ratio: msg.ratio });
        return;
      }

      pendingJobs.delete(msg.id);

      if (msg.type === "done") {
        activeModel = msg.modelUsed;
        status = "ready";
        pending.resolve(msg.buffer);
        return;
      }

      console.warn("[DuoSnap] Worker AI HD gagal:", msg.message);
      pending.resolve(null);
    };

    worker.onerror = (event: ErrorEvent) => {
      console.warn("[DuoSnap] Error fatal Web Worker AI HD:", event.message);
      abortHdRemovalWorker();
      status = "unavailable";
    };

    workerInstance = worker;
    return worker;
  } catch (error) {
    console.warn("[DuoSnap] Tidak bisa membuat Web Worker AI HD:", error);
    status = "unavailable";
    return null;
  }
}

/**
 * Menghentikan Web Worker AI HD secara instan (< 10ms) saat user klik
 * `Lewati`, `×`, `Escape`, `Ulangi`, atau meninggalkan studio.
 */
export function abortHdRemovalWorker(): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }

  if (pendingJobs.size > 0) {
    for (const job of pendingJobs.values()) {
      job.resolve(null);
    }
    pendingJobs.clear();
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

async function decodeAndResizeBitmap(
  buffer: ArrayBuffer,
  targetWidth: number,
  targetHeight: number,
): Promise<ImageBitmap | null> {
  const resultBlob = new Blob([buffer], { type: "image/png" });
  const rawBitmap = await createImageBitmap(resultBlob);

  if (rawBitmap.width === targetWidth && rawBitmap.height === targetHeight) {
    return rawBitmap;
  }

  const resizedCanvas = document.createElement("canvas");
  resizedCanvas.width = targetWidth;
  resizedCanvas.height = targetHeight;
  try {
    const ctx = resizedCanvas.getContext("2d");
    if (!ctx) {
      return null;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(rawBitmap, 0, 0, targetWidth, targetHeight);

    return await createImageBitmap(resizedCanvas);
  } finally {
    try {
      rawBitmap.close();
    } catch {
      // Abaikan bila bitmap sudah ditutup
    }
    resizedCanvas.width = 0;
    resizedCanvas.height = 0;
  }
}

/**
 * Memproses satu kanvas statis menjadi cutout RGBA transparan beresolusi tinggi
 * melalui Web Worker terpisah agar UI tetap 60fps responsif.
 */
export async function removeBackgroundHdFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  onProgress?: (info: HdRemovalProgressInfo) => void,
): Promise<ImageBitmap | null> {
  if (typeof window === "undefined") return null;

  try {
    const inputBlob = await canvasToPngBlob(sourceCanvas);
    if (!inputBlob) return null;

    const worker = getOrCreateWorker();
    if (!worker) {
      return null;
    }

    if (status === "idle") {
      status = "loading";
    }

    const inputBuffer = await inputBlob.arrayBuffer();
    const jobId = `bg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const outBuffer = await new Promise<ArrayBuffer | null>((resolve) => {
      pendingJobs.set(jobId, { resolve, onProgress });
      const request: BgRemovalWorkerRequest = {
        id: jobId,
        buffer: inputBuffer,
        mimeType: "image/png",
      };
      worker.postMessage(request, [inputBuffer]);
    });

    if (!outBuffer) {
      return null;
    }

    return await decodeAndResizeBitmap(outBuffer, targetWidth, targetHeight);
  } catch (error) {
    console.warn(
      "[DuoSnap] AI HD background removal gagal, pakai foto asli:",
      error,
    );
    return null;
  }
}

/**
 * Helper untuk memproses `ImageBitmap` hasil jepretan kamera secara langsung
 * di Web Worker (dipakai saat transisi Langkah 2 → Langkah 3).
 */
export async function removeBackgroundHdFromBitmap(
  bitmap: ImageBitmap,
  targetWidth: number,
  targetHeight: number,
  onProgress?: (info: HdRemovalProgressInfo) => void,
): Promise<ImageBitmap | null> {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    return await removeBackgroundHdFromCanvas(
      canvas,
      targetWidth,
      targetHeight,
      onProgress,
    );
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
