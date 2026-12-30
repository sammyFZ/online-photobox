/**
 * Wrapper lazy singleton untuk MediaPipe Selfie Segmenter (`@mediapipe/tasks-vision`).
 *
 * Peningkatan Hybrid Tahap 1 (Live Preview & Klip Dual-GIF 10fps):
 * - Menggunakan model utama `selfie_multiclass_256x256.tflite` (memisahkan latar,
 *   rambut, kulit tubuh, wajah, pakaian, dan aksesori) dengan fallback otomatis ke
 *   `selfie_segmenter.tflite` jika gagal dimuat.
 * - Kurva *smoothstep* halo-trim untuk memangkas warna tembok di tepi tubuh.
 * - *Temporal smoothing* antar-frame agar pinggiran tidak bergetar (*flicker*).
 * - Soft edge feathering (`blur(1.2px)`) saat `destination-in` agar mask 256×256
 *   halus ketika di-upscale ke viewfinder `960×720`.
 */

import type { ImageSegmenter, ImageSegmenterResult } from "@mediapipe/tasks-vision";

const MEDIAPIPE_WASM_CDN =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const SELFIE_MULTICLASS_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float16/latest/selfie_multiclass_256x256.tflite";
const SELFIE_BINARY_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

export type SegmenterStatus = "idle" | "loading" | "ready" | "unavailable";
export type ActiveModelKind = "multiclass" | "binary";

export interface CutoutRenderOptions {
  mirror: boolean;
  scale: number;
  offsetX: number;
  offsetY: number;
  bgRemovalEnabled: boolean;
}

export interface RefineAlphaMaskOptions {
  lowThreshold?: number;
  highThreshold?: number;
  smoothing?: number;
}

export interface RefineAlphaMaskParams {
  confidence: Float32Array;
  /** True untuk channel 0 model multiclass (skor background -> dibalik menjadi foreground). */
  isBackgroundConfidence: boolean;
  outRgba: Uint8ClampedArray;
  prevAlpha: Float32Array | null;
  options?: RefineAlphaMaskOptions;
}

/**
 * Fungsi murni untuk menghaluskan mask alpha:
 * 1. Membalik skor bila berasal dari channel background (multiclass index 0).
 * 2. Memangkas halo tepi dengan kurva smoothstep `t^2 * (3 - 2t)`.
 * 3. Menerapkan temporal smoothing terhadap frame sebelumnya untuk mengurangi flicker.
 */
export function refineAlphaMaskBuffer(
  params: RefineAlphaMaskParams,
): Float32Array {
  const {
    confidence,
    isBackgroundConfidence,
    outRgba,
    options,
  } = params;

  const lowThreshold = options?.lowThreshold ?? 0.38;
  const highThreshold = options?.highThreshold ?? 0.76;
  const smoothing = Math.max(0, Math.min(0.95, options?.smoothing ?? 0.28));
  const span = Math.max(0.0001, highThreshold - lowThreshold);
  const pixelCount = confidence.length;

  const nextAlpha =
    params.prevAlpha && params.prevAlpha.length === pixelCount
      ? params.prevAlpha
      : new Float32Array(pixelCount);
  const hasHistory =
    params.prevAlpha !== null && params.prevAlpha.length === pixelCount;

  for (let i = 0; i < pixelCount; i += 1) {
    const rawConf = confidence[i] ?? 0;
    const fgConf = isBackgroundConfidence ? 1 - rawConf : rawConf;

    let rawAlpha = 0;
    if (fgConf >= highThreshold) {
      rawAlpha = 1;
    } else if (fgConf > lowThreshold) {
      const t = (fgConf - lowThreshold) / span;
      rawAlpha = t * t * (3 - 2 * t);
    }

    const smoothed = hasHistory
      ? nextAlpha[i]! * smoothing + rawAlpha * (1 - smoothing)
      : rawAlpha;
    const clamped = smoothed < 0 ? 0 : smoothed > 1 ? 1 : smoothed;
    nextAlpha[i] = clamped;

    const offset = i * 4;
    outRgba[offset] = 255;
    outRgba[offset + 1] = 255;
    outRgba[offset + 2] = 255;
    outRgba[offset + 3] = Math.round(clamped * 255);
  }

  return nextAlpha;
}

let segmenterInstance: ImageSegmenter | null = null;
let segmenterInitPromise: Promise<ImageSegmenter | null> | null = null;
let segmenterGeneration = 0;
let currentStatus: SegmenterStatus = "idle";
let activeModelKind: ActiveModelKind = "multiclass";
let lastTimestampMs = 0;

export function resetTemporalMaskHistory(): void {
  prevMaskAlpha = null;
}

// Offscreen scratch canvases & history mask untuk menghindari alokasi per frame
let maskCanvas: HTMLCanvasElement | null = null;
let maskImageData: ImageData | null = null;
let prevMaskAlpha: Float32Array | null = null;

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
    prevMaskAlpha = null;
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

export function getActiveModelKind(): ActiveModelKind {
  return activeModelKind;
}

async function createSegmenterWithFallback(
  vision: typeof import("@mediapipe/tasks-vision"),
  fileset: Awaited<ReturnType<typeof vision.FilesetResolver.forVisionTasks>>,
  modelAssetPath: string,
): Promise<ImageSegmenter> {
  try {
    return await vision.ImageSegmenter.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath,
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
  } catch {
    return await vision.ImageSegmenter.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath,
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
  }
}

/**
 * Menginisialisasi MediaPipe Selfie Segmenter (singleton).
 * Mencoba `selfie_multiclass_256x256` terlebih dahulu (GPU → CPU),
 * lalu fallback ke `selfie_segmenter` (GPU → CPU) bila gagal.
 */
export async function initSelfieSegmenter(): Promise<ImageSegmenter | null> {
  if (typeof window === "undefined") return null;
  if (segmenterInstance) return segmenterInstance;
  if (segmenterInitPromise) return segmenterInitPromise;

  const myGen = segmenterGeneration;
  currentStatus = "loading";

  segmenterInitPromise = (async () => {
    try {
      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(
        MEDIAPIPE_WASM_CDN,
      );

      if (myGen !== segmenterGeneration) {
        return null;
      }

      let instance: ImageSegmenter;
      let resolvedKind: ActiveModelKind = "multiclass";
      try {
        instance = await createSegmenterWithFallback(
          vision,
          fileset,
          SELFIE_MULTICLASS_MODEL_URL,
        );
      } catch (multiclassError) {
        console.warn(
          "[DuoSnap] Multiclass segmenter gagal, fallback ke binary:",
          multiclassError,
        );
        instance = await createSegmenterWithFallback(
          vision,
          fileset,
          SELFIE_BINARY_MODEL_URL,
        );
        resolvedKind = "binary";
      }

      if (myGen !== segmenterGeneration) {
        try {
          instance.close();
        } catch {
          // Abaikan error saat menutup instance yang sudah dibatalkan
        }
        return null;
      }

      segmenterInstance = instance;
      activeModelKind = resolvedKind;
      prevMaskAlpha = null;
      currentStatus = "ready";
      return instance;
    } catch (error) {
      console.warn("[DuoSnap] MediaPipe segmenter tidak tersedia:", error);
      if (myGen === segmenterGeneration) {
        currentStatus = "unavailable";
        segmenterInitPromise = null;
      }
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

    const isMulticlass =
      activeModelKind === "multiclass" && confidenceMasks.length >= 6;
    const targetMask = isMulticlass
      ? confidenceMasks[0]
      : confidenceMasks.length > 1
        ? confidenceMasks[1]
        : confidenceMasks[0];
    if (!targetMask) return false;

    const maskW = targetMask.width;
    const maskH = targetMask.height;
    const floatMask = targetMask.getAsFloat32Array();
    const maskBundle = ensureMaskCanvas(maskW, maskH);
    if (!maskBundle) return false;

    prevMaskAlpha = refineAlphaMaskBuffer({
      confidence: floatMask,
      isBackgroundConfidence: isMulticlass,
      outRgba: maskBundle.imageData.data,
      prevAlpha: prevMaskAlpha,
      options: {
        lowThreshold: 0.38,
        highThreshold: 0.76,
        smoothing: 0.28,
      },
    });

    maskBundle.ctx.putImageData(maskBundle.imageData, 0, 0);

    // Feathering tipis 1.2px saat compositing destination-in agar tepi upscale halus
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    ctx.filter = "blur(1.2px)";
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
 * Memotong latar satu frame klip `ImageBitmap` (480x360) menggunakan MediaPipe
 * secara batch (Opsi 1A-Batch di modal HAPUS_LATAR_AI.EXE) agar latar Langkah 3
 * tampil juga di `highlight.gif` & `live-strip.gif` tanpa membebani countdown.
 */
export async function segmentClipBitmapToCutout(
  source: ImageBitmap,
): Promise<ImageBitmap | null> {
  if (typeof document === "undefined" || !segmenterInstance) return null;
  if (source.width <= 0 || source.height <= 0) return null;

  const width = source.width;
  const height = source.height;
  const workCanvas = document.createElement("canvas");
  workCanvas.width = width;
  workCanvas.height = height;

  let result: ImageSegmenterResult | null = null;
  try {
    const ctx = workCanvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(source, 0, 0, width, height);

    const now = performance.now();
    const timestampMs = now > lastTimestampMs ? now : lastTimestampMs + 1;
    lastTimestampMs = timestampMs;

    result = segmenterInstance.segmentForVideo(workCanvas, timestampMs);
    const confidenceMasks = result.confidenceMasks;
    if (!confidenceMasks || confidenceMasks.length === 0) {
      return null;
    }

    const isMulticlass =
      activeModelKind === "multiclass" && confidenceMasks.length >= 6;
    const targetMask = isMulticlass
      ? confidenceMasks[0]
      : confidenceMasks.length > 1
        ? confidenceMasks[1]
        : confidenceMasks[0];
    if (!targetMask) return null;

    const maskW = targetMask.width;
    const maskH = targetMask.height;
    const floatMask = targetMask.getAsFloat32Array();
    const maskBundle = ensureMaskCanvas(maskW, maskH);
    if (!maskBundle) return null;

    prevMaskAlpha = refineAlphaMaskBuffer({
      confidence: floatMask,
      isBackgroundConfidence: isMulticlass,
      outRgba: maskBundle.imageData.data,
      prevAlpha: prevMaskAlpha,
      options: {
        lowThreshold: 0.38,
        highThreshold: 0.76,
        smoothing: 0.28,
      },
    });

    maskBundle.ctx.putImageData(maskBundle.imageData, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    ctx.filter = "blur(1.2px)";
    ctx.drawImage(maskBundle.canvas, 0, 0, width, height);
    ctx.restore();

    return await createImageBitmap(workCanvas);
  } catch (error) {
    console.warn("[DuoSnap] Gagal memotong latar frame klip GIF:", error);
    return null;
  } finally {
    if (result) {
      result.close();
    }
    workCanvas.width = 0;
    workCanvas.height = 0;
  }
}

/**
 * Membersihkan instance MediaPipe dan riwayat mask saat meninggalkan studio atau selesai batch.
 */
export function disposeSelfieSegmenter(): void {
  segmenterGeneration += 1;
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
  activeModelKind = "multiclass";
  if (maskCanvas) {
    maskCanvas.width = 0;
    maskCanvas.height = 0;
    maskCanvas = null;
  }
  maskImageData = null;
  prevMaskAlpha = null;
}
