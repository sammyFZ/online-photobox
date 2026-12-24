/**
 * Wrapper lazy singleton untuk MediaPipe Selfie Segmenter (`@mediapipe/tasks-vision`).
 *
 * Fitur kunci:
 * - Di-load secara lazy di browser agar tidak membebani bundle SSR / halaman non-studio.
 * - Menggunakan canvas masker internal <= 480px untuk menjaga performa 15–20 fps di HP.
 * - Fallback aman: jika WebGL/WASM/CDN gagal dimuat, mengembalikan status unavailable
 *   sehingga kamera tetap berjalan normal tanpa crash.
 */

import type { ImageSegmenter, ImageSegmenterResult } from "@mediapipe/tasks-vision";

const MEDIAPIPE_WASM_CDN =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm";
const SELFIE_SEGMENTER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

export type SegmenterStatus = "idle" | "loading" | "ready" | "unavailable";

export interface CutoutRenderOptions {
  mirror: boolean;
  scale: number;
  offsetX: number;
  offsetY: number;
  bgRemovalEnabled: boolean;
}

let segmenterInstance: ImageSegmenter | null = null;
let segmenterInitPromise: Promise<ImageSegmenter | null> | null = null;
let currentStatus: SegmenterStatus = "idle";
let lastTimestampMs = 0;

// Offscreen scratch canvases untuk menghindari alokasi memori di setiap frame
let maskCanvas: HTMLCanvasElement | null = null;
let maskImageData: ImageData | null = null;

function ensureMaskCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData: ImageData;
} | null {
  if (typeof document === "undefined") return null;

  if (!maskCanvas) {
    maskCanvas = document.createElement("canvas");
  }
  if (maskCanvas.width !== width || maskCanvas.height !== height) {
    maskCanvas.width = width;
    maskCanvas.height = height;
    maskImageData = null;
  }

  const ctx = maskCanvas.getContext("2d");
  if (!ctx) return null;

  if (
    !maskImageData ||
    maskImageData.width !== width ||
    maskImageData.height !== height
  ) {
    maskImageData = ctx.createImageData(width, height);
  }

  return { canvas: maskCanvas, ctx, imageData: maskImageData };
}

export function getSegmenterStatus(): SegmenterStatus {
  return currentStatus;
}

/**
 * Menginisialisasi MediaPipe Selfie Segmenter (singleton).
 * Aman dipanggil berkali-kali; akan memakai instance/promise yang sudah ada.
 */
export async function initSelfieSegmenter(): Promise<ImageSegmenter | null> {
  if (typeof window === "undefined") return null;
  if (segmenterInstance) return segmenterInstance;
  if (segmenterInitPromise) return segmenterInitPromise;

  currentStatus = "loading";

  segmenterInitPromise = (async () => {
    try {
      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(
        MEDIAPIPE_WASM_CDN,
      );

      let instance: ImageSegmenter;
      try {
        instance = await vision.ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: SELFIE_SEGMENTER_MODEL_URL,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      } catch {
        // Fallback ke CPU jika GPU delegate ditolak oleh browser / driver
        instance = await vision.ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: SELFIE_SEGMENTER_MODEL_URL,
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      }

      segmenterInstance = instance;
      currentStatus = "ready";
      return instance;
    } catch (error) {
      console.warn("[DuoSnap] MediaPipe segmenter tidak tersedia:", error);
      currentStatus = "unavailable";
      segmenterInitPromise = null;
      return null;
    }
  })();

  return segmenterInitPromise;
}

/**
 * Menggambar video sumber (aspect-cover + mirror + scale + offset) ke kanvas target.
 */
export function drawTransformedSource(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  options: Pick<CutoutRenderOptions, "mirror" | "scale" | "offsetX" | "offsetY">,
): void {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.height;

  if (srcWidth <= 0 || srcHeight <= 0) return;

  const coverScale = Math.max(targetWidth / srcWidth, targetHeight / srcHeight);
  const effectiveScale = coverScale * Math.max(0.8, Math.min(2, options.scale));
  const drawW = srcWidth * effectiveScale;
  const drawH = srcHeight * effectiveScale;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  ctx.translate(
    targetWidth / 2 + options.offsetX * targetWidth * 0.25,
    targetHeight / 2 + options.offsetY * targetHeight * 0.25,
  );
  if (options.mirror) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

/**
 * Merender satu frame video menjadi cutout RGBA transparan (jika AI BG Removal aktif & siap)
 * atau frame penuh (jika AI BG Removal dimatikan / unavailable).
 * Mengembalikan `true` jika masking transparan berhasil diterapkan pada frame ini.
 */
export function renderVideoCutoutToCanvas(
  video: HTMLVideoElement,
  targetCanvas: HTMLCanvasElement,
  options: CutoutRenderOptions,
): boolean {
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return false;

  const width = targetCanvas.width;
  const height = targetCanvas.height;
  ctx.clearRect(0, 0, width, height);

  if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return false;
  }

  drawTransformedSource(ctx, video, width, height, options);

  if (!options.bgRemovalEnabled || !segmenterInstance) {
    return false;
  }

  // MediaPipe VIDEO mode wajib menerima timestamp monotonically increasing
  const now = performance.now();
  const timestampMs = now > lastTimestampMs ? now : lastTimestampMs + 1;
  lastTimestampMs = timestampMs;

  let result: ImageSegmenterResult | null = null;
  try {
    result = segmenterInstance.segmentForVideo(video, timestampMs);
    const confidenceMasks = result.confidenceMasks;
    if (!confidenceMasks || confidenceMasks.length === 0) {
      return false;
    }

    // Untuk selfie_segmenter, indeks 0 adalah foreground person confidence (0..1)
    // Jika model mengembalikan 2 channel (background, person), gunakan indeks 1.
    const personMask =
      confidenceMasks.length > 1 ? confidenceMasks[1] : confidenceMasks[0];
    if (!personMask) return false;

    const maskW = personMask.width;
    const maskH = personMask.height;
    const floatMask = personMask.getAsFloat32Array();
    const maskBundle = ensureMaskCanvas(maskW, maskH);
    if (!maskBundle) return false;

    const data = maskBundle.imageData.data;
    const pixelCount = maskW * maskH;

    // Soft-threshold halus (0.28..0.68) agar tepi rambut tidak bergerigi kasar
    for (let i = 0; i < pixelCount; i += 1) {
      const confidence = floatMask[i] ?? 0;
      let alpha = 0;
      if (confidence >= 0.68) {
        alpha = 255;
      } else if (confidence > 0.28) {
        alpha = Math.round(((confidence - 0.28) / 0.4) * 255);
      }
      const offset = i * 4;
      data[offset] = 255;
      data[offset + 1] = 255;
      data[offset + 2] = 255;
      data[offset + 3] = alpha;
    }

    maskBundle.ctx.putImageData(maskBundle.imageData, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    drawTransformedSource(ctx, maskBundle.canvas, width, height, options);
    ctx.restore();

    return true;
  } catch (error) {
    console.warn("[DuoSnap] Gagal menjalankan segmentasi frame:", error);
    return false;
  } finally {
    if (result) {
      result.close();
    }
  }
}

/**
 * Membersihkan instance MediaPipe saat meninggalkan studio jika diperlukan.
 */
export function disposeSelfieSegmenter(): void {
  if (segmenterInstance) {
    try {
      segmenterInstance.close();
    } catch {
      // Abaikan
    }
    segmenterInstance = null;
  }
  segmenterInitPromise = null;
  currentStatus = "idle";
  maskCanvas = null;
  maskImageData = null;
}
