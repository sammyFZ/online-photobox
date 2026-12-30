/**
 * Mesin Compositing 5-Lapisan DuoSnap (PRD §5.4 & Architecture.md).
 *
 * Urutan lapisan baku di setiap slot & kanvas strip:
 * - Layer 0: Background pilihan Langkah 3 (`drawBackgroundToCanvas`)
 * - Layer 1 & 2: Cutout subjek transparan RGBA (`ImageBitmap` dari `cutout-store.ts`)
 * - Layer 3: Filter Warna (`normal` | `bw` | `warm-vintage` | `soft-pastel`)
 * - Layer 4: Bingkai template same-origin (`/frames/{frameStyle}.svg`), garis border pixel `#2A121F`,
 *            serta bilah footer DuoSnap bertanggal.
 */

import {
  drawBackgroundToCanvas,
  isValidBackgroundId,
  DEFAULT_BACKGROUND_ID,
} from "./backgrounds";
import type { CapturedPoseMemory } from "./cutout-store";
import {
  getFrameStyleById,
  type FrameStyleId,
} from "./frame-styles";
import {
  buildPingPongIndices,
  CLIP_FRAME_HEIGHT,
  CLIP_FRAME_WIDTH,
  getGifSamplingConfig,
  MAX_STRIP_PNG_BYTES,
} from "./gif-duration";
import {
  computeGridLayout,
  type GridCols,
  type GridRows,
} from "./grid-layout";
import type { BoothFilter } from "@/stores/useBoothStore";

export interface BoothFilterMeta {
  id: BoothFilter;
  label: string;
  cssFilter: string;
}

export const BOOTH_FILTERS: readonly BoothFilterMeta[] = [
  { id: "normal", label: "Normal", cssFilter: "none" },
  {
    id: "bw",
    label: "B&W",
    cssFilter: "grayscale(1) contrast(1.08)",
  },
  {
    id: "warm-vintage",
    label: "Warm Vintage",
    cssFilter: "sepia(0.32) saturate(1.18) contrast(1.04)",
  },
  {
    id: "soft-pastel",
    label: "Soft Pastel",
    cssFilter: "saturate(0.86) brightness(1.06) contrast(0.95)",
  },
] as const;

export function getFilterCssString(filter: BoothFilter): string {
  return (
    BOOTH_FILTERS.find((item) => item.id === filter)?.cssFilter ?? "none"
  );
}

// Cache image SVG frame same-origin agar tidak di-fetch ulang tiap ganti latar
const frameOverlayCache = new Map<FrameStyleId, Promise<HTMLImageElement | null>>();

export function loadFrameOverlayImage(
  frameStyle: FrameStyleId,
): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }

  const cached = frameOverlayCache.get(frameStyle);
  if (cached) return cached;

  const meta = getFrameStyleById(frameStyle);
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new window.Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => {
      frameOverlayCache.delete(frameStyle);
      resolve(null);
    };
    img.src = meta.assetPath;
  });

  frameOverlayCache.set(frameStyle, promise);
  return promise;
}

/**
 * Menggambar dasar bingkai strip sesuai gaya `FrameStyleId` (sinkron dengan `frame-catalog.ts`).
 */
export function drawFrameBasePattern(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frameStyle: FrameStyleId,
): void {
  switch (frameStyle) {
    case "classic-pink":
      ctx.fillStyle = "#FF9EC4";
      ctx.fillRect(0, 0, width, height);
      return;

    case "y2k-checkered": {
      const tile = 28;
      for (let y = 0; y < height; y += tile) {
        for (let x = 0; x < width; x += tile) {
          const isAlt = (Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 0;
          ctx.fillStyle = isAlt ? "#FFD1E3" : "#FF9EC4";
          ctx.fillRect(x, y, tile, tile);
        }
      }
      return;
    }

    case "sakura-stripes": {
      ctx.fillStyle = "#FFD1E3";
      ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.fillStyle = "#FFE066";
      const stripeW = 24;
      for (let offset = -height; offset < width + height; offset += stripeW * 2) {
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + stripeW, 0);
        ctx.lineTo(offset + stripeW - height, height);
        ctx.lineTo(offset - height, height);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    case "arcade-gold":
      ctx.fillStyle = "#FFE066";
      ctx.fillRect(0, 0, width, height);
      return;

    case "mint-soda":
      ctx.fillStyle = "#B9F6D8";
      ctx.fillRect(0, 0, width, height);
      return;

    case "minimal-berry":
      ctx.fillStyle = "#2A121F";
      ctx.fillRect(0, 0, width, height);
      return;
  }
}

export function formatStripDateLabel(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}.${month}.${year}`;
}

export function formatSessionTimer(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface ComposeStripOptions {
  gridCols: GridCols;
  gridRows: GridRows;
  frameStyle: FrameStyleId;
  backgroundId: string;
  filter: BoothFilter;
  poses: readonly (CapturedPoseMemory | undefined)[];
  /** Override indeks frame klip yang dipakai untuk setiap pose (khusus `live-strip.gif`) */
  clipFrameIndex?: number;
  /** Skala resolusi output (1.0 untuk strip.png full-res, <1 untuk preview / live-strip.gif) */
  outputScale?: number;
  /** Tanggal yang tercetak di footer strip */
  dateLabel?: string;
}

/**
 * Menggambar seluruh komposisi photo strip (Layer 0 -> Layer 4) ke sebuah `<canvas>`.
 */
export async function renderStripToCanvas(
  canvas: HTMLCanvasElement,
  options: ComposeStripOptions,
): Promise<void> {
  const layout = computeGridLayout(options.gridCols, options.gridRows);
  const scale = options.outputScale ?? 1;
  const targetWidth = Math.max(1, Math.round(layout.canvasWidth * scale));
  const targetHeight = Math.max(1, Math.round(layout.canvasHeight * scale));

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Context 2D kanvas tidak tersedia.");
  }

  const safeBackgroundId = isValidBackgroundId(options.backgroundId)
    ? options.backgroundId
    : DEFAULT_BACKGROUND_ID;
  const frameMeta = getFrameStyleById(options.frameStyle);
  const filterCss = getFilterCssString(options.filter);
  const overlayImage = await loadFrameOverlayImage(options.frameStyle);

  ctx.save();
  ctx.scale(scale, scale);

  // 1. Dasar frame bingkai
  drawFrameBasePattern(ctx, layout.canvasWidth, layout.canvasHeight, options.frameStyle);

  // 2. Render tiap slot grid (Layer 0 Background + Layer 1 Cutout + Layer 3 Filter)
  for (const slot of layout.slots) {
    const pose = options.poses[slot.index];
    const sourceBitmap =
      pose && options.clipFrameIndex !== undefined && pose.clipCutouts.length > 0
        ? pose.clipCutouts[
            Math.min(options.clipFrameIndex, pose.clipCutouts.length - 1)
          ]
        : pose?.staticCutout;

    ctx.save();
    ctx.beginPath();
    ctx.rect(slot.x, slot.y, slot.width, slot.height);
    ctx.clip();

    // Terapkan filter warna pada komposisi slot (Layer 0 + Layer 1)
    ctx.filter = filterCss;

    // Layer 0: Latar belakang pilihan Langkah 3
    ctx.save();
    ctx.translate(slot.x, slot.y);
    drawBackgroundToCanvas(ctx, slot.width, slot.height, safeBackgroundId);
    ctx.restore();

    // Layer 1 & 2: Cutout subjek transparan
    if (sourceBitmap) {
      drawBitmapCover(ctx, sourceBitmap, slot.x, slot.y, slot.width, slot.height);
    } else {
      // Placeholder ramah jika slot belum terisi
      ctx.filter = "none";
      ctx.fillStyle = "rgba(42, 18, 31, 0.08)";
      ctx.fillRect(slot.x, slot.y, slot.width, slot.height);
      ctx.fillStyle = "#2A121F";
      ctx.font = "700 28px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        `POSE ${slot.index + 1}`,
        slot.x + slot.width / 2,
        slot.y + slot.height / 2,
      );
    }

    ctx.restore();

    // Crisp 4px pixel border per slot (tanpa filter)
    ctx.strokeStyle = frameMeta.borderColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(slot.x + 2, slot.y + 2, slot.width - 4, slot.height - 4);
  }

  // 3. Footer strip 16-bit
  const footerX = layout.outerPadding;
  const footerY =
    layout.canvasHeight - layout.outerPadding - layout.footerHeight + 24;
  const footerW = layout.canvasWidth - layout.outerPadding * 2;
  const footerH = layout.footerHeight - 24;

  // Hard pixel drop-shadow di bawah kotak footer
  ctx.fillStyle = "#2A121F";
  ctx.fillRect(footerX + 6, footerY + 6, footerW, footerH);

  ctx.fillStyle = frameMeta.footerBg;
  ctx.fillRect(footerX, footerY, footerW, footerH);
  ctx.strokeStyle = frameMeta.borderColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(footerX, footerY, footerW, footerH);

  ctx.fillStyle = frameMeta.footerTextColor;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = '700 32px "Silkscreen", "JetBrains Mono", monospace';
  ctx.fillText("DUOSNAP", footerX + 28, footerY + footerH * 0.4);

  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(
    `${frameMeta.name.toUpperCase()} • ${layout.cols}x${layout.rows}`,
    footerX + 28,
    footerY + footerH * 0.74,
  );

  ctx.textAlign = "right";
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText(
    options.dateLabel ?? formatStripDateLabel(),
    footerX + footerW - 28,
    footerY + footerH * 0.56,
  );

  // 4. Layer 4: Overlay SVG same-origin (sudut bintang pixel / bracket retro + border luar)
  if (overlayImage) {
    ctx.drawImage(overlayImage, 0, 0, layout.canvasWidth, layout.canvasHeight);
  } else {
    ctx.strokeStyle = frameMeta.borderColor;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, layout.canvasWidth - 8, layout.canvasHeight - 8);
  }

  ctx.restore();
}

function drawBitmapCover(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const bw = bitmap.width;
  const bh = bitmap.height;
  if (bw <= 0 || bh <= 0) return;

  const coverScale = Math.max(dw / bw, dh / bh);
  const drawW = bw * coverScale;
  const drawH = bh * coverScale;
  const drawX = dx + (dw - drawW) / 2;
  const drawY = dy + (dh - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, drawX, drawY, drawW, drawH);
}

/**
 * Melepaskan backing store memori GPU/RAM pada scratch `<canvas>`.
 */
function releaseScratchCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Menghasilkan file akhir `strip.png` resolusi penuh sebagai Blob (`<= 8 MB`).
 */
export async function composeFinalStripPngBlob(
  options: Omit<ComposeStripOptions, "clipFrameIndex" | "outputScale">,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  try {
    await renderStripToCanvas(canvas, { ...options, outputScale: 1 });

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error("Gagal mengekspor strip.png dari kanvas."));
          }
        },
        "image/png",
      );
    });

    if (blob.size > MAX_STRIP_PNG_BYTES) {
      throw new Error(
        `Ukuran strip.png melebihi batas 8 MB (${Math.round(blob.size / 1024 / 1024)} MB).`,
      );
    }

    return blob;
  } finally {
    releaseScratchCanvas(canvas);
  }
}

export interface GifFramePayload {
  width: number;
  height: number;
  delayMs: number;
  durationMs: number;
  frames: Uint8ClampedArray[];
}

export interface DualGifFramesBundle {
  highlight: GifFramePayload;
  liveStrip: GifFramePayload;
}

/**
 * Merender frame RGBA khusus `highlight.gif` (`480x360`, Pose 1 -> Pose K, <= 5000 ms).
 * Dipisahkan agar dapat di-encode berurutan sebelum `live-strip.gif` demi memangkas puncak RAM mobile.
 */
export function composeHighlightGifFrames(
  options: Omit<ComposeStripOptions, "clipFrameIndex" | "outputScale">,
): GifFramePayload {
  const layout = computeGridLayout(options.gridCols, options.gridRows);
  const sampling = getGifSamplingConfig(layout.poseCount);
  const safeBackgroundId = isValidBackgroundId(options.backgroundId)
    ? options.backgroundId
    : DEFAULT_BACKGROUND_ID;
  const filterCss = getFilterCssString(options.filter);
  const frameMeta = getFrameStyleById(options.frameStyle);

  const highlightCanvas = document.createElement("canvas");
  highlightCanvas.width = CLIP_FRAME_WIDTH;
  highlightCanvas.height = CLIP_FRAME_HEIGHT;
  const hCtx = highlightCanvas.getContext("2d", { willReadFrequently: true });
  if (!hCtx) {
    releaseScratchCanvas(highlightCanvas);
    throw new Error("Context 2D untuk highlight.gif tidak tersedia.");
  }

  const highlightFrames: Uint8ClampedArray[] = [];

  try {
    for (let poseIdx = 0; poseIdx < layout.poseCount; poseIdx += 1) {
      const pose = options.poses[poseIdx];
      const clipList = pose?.clipCutouts ?? [];

      for (let f = 0; f < sampling.framesPerPose; f += 1) {
        const sourceBitmap =
          clipList.length > 0
            ? clipList[Math.min(f, clipList.length - 1)]
            : pose?.staticCutout;

        hCtx.save();
        hCtx.clearRect(0, 0, CLIP_FRAME_WIDTH, CLIP_FRAME_HEIGHT);
        hCtx.filter = filterCss;
        drawBackgroundToCanvas(hCtx, CLIP_FRAME_WIDTH, CLIP_FRAME_HEIGHT, safeBackgroundId);
        if (sourceBitmap) {
          drawBitmapCover(
            hCtx,
            sourceBitmap,
            0,
            0,
            CLIP_FRAME_WIDTH,
            CLIP_FRAME_HEIGHT,
          );
        }
        hCtx.restore();

        // Aksen bingkai pixel tipis + badge nomor pose di sudut kiri atas highlight
        hCtx.strokeStyle = frameMeta.borderColor;
        hCtx.lineWidth = 6;
        hCtx.strokeRect(3, 3, CLIP_FRAME_WIDTH - 6, CLIP_FRAME_HEIGHT - 6);

        hCtx.fillStyle = "#2A121F";
        hCtx.fillRect(14, 14, 102, 26);
        hCtx.fillStyle = frameMeta.accentColor;
        hCtx.fillRect(12, 12, 102, 26);
        hCtx.strokeStyle = "#2A121F";
        hCtx.lineWidth = 2;
        hCtx.strokeRect(12, 12, 102, 26);
        hCtx.fillStyle = "#2A121F";
        hCtx.font = '700 12px "JetBrains Mono", monospace';
        hCtx.textAlign = "left";
        hCtx.textBaseline = "middle";
        hCtx.fillText(`POSE ${poseIdx + 1}/${layout.poseCount}`, 20, 25);

        const imageData = hCtx.getImageData(
          0,
          0,
          CLIP_FRAME_WIDTH,
          CLIP_FRAME_HEIGHT,
        );
        highlightFrames.push(imageData.data);
      }
    }
  } finally {
    releaseScratchCanvas(highlightCanvas);
  }

  return {
    width: CLIP_FRAME_WIDTH,
    height: CLIP_FRAME_HEIGHT,
    delayMs: sampling.frameDelayMs,
    durationMs: highlightFrames.length * sampling.frameDelayMs,
    frames: highlightFrames,
  };
}

/**
 * Merender frame RGBA khusus `live-strip.gif` (layout grid utuh <= 440x720, ping-pong serentak, <= 5000 ms).
 */
export async function composeLiveStripGifFrames(
  options: Omit<ComposeStripOptions, "clipFrameIndex" | "outputScale">,
): Promise<GifFramePayload> {
  const layout = computeGridLayout(options.gridCols, options.gridRows);
  const sampling = getGifSamplingConfig(layout.poseCount);
  const dateLabel = options.dateLabel ?? formatStripDateLabel();
  const pingPongIndices = buildPingPongIndices(sampling.framesPerPose);

  const liveCanvas = document.createElement("canvas");
  liveCanvas.width = layout.liveStrip.width;
  liveCanvas.height = layout.liveStrip.height;
  const lCtx = liveCanvas.getContext("2d", { willReadFrequently: true });
  if (!lCtx) {
    releaseScratchCanvas(liveCanvas);
    throw new Error("Context 2D untuk live-strip.gif tidak tersedia.");
  }

  const liveStripFrames: Uint8ClampedArray[] = [];
  let liveCanvasWidth = layout.liveStrip.width;
  let liveCanvasHeight = layout.liveStrip.height;

  try {
    for (const frameIdx of pingPongIndices) {
      await renderStripToCanvas(liveCanvas, {
        ...options,
        clipFrameIndex: frameIdx,
        outputScale: layout.liveStrip.scale,
        dateLabel,
      });

      const imageData = lCtx.getImageData(
        0,
        0,
        liveCanvas.width,
        liveCanvas.height,
      );
      liveStripFrames.push(imageData.data);
    }
    liveCanvasWidth = liveCanvas.width;
    liveCanvasHeight = liveCanvas.height;
  } finally {
    releaseScratchCanvas(liveCanvas);
  }

  return {
    width: liveCanvasWidth,
    height: liveCanvasHeight,
    delayMs: sampling.frameDelayMs,
    durationMs: liveStripFrames.length * sampling.frameDelayMs,
    frames: liveStripFrames,
  };
}

/**
 * Merender seluruh frame RGBA untuk `highlight.gif` & `live-strip.gif`.
 */
export async function composeDualGifFrames(
  options: Omit<ComposeStripOptions, "clipFrameIndex" | "outputScale">,
): Promise<DualGifFramesBundle> {
  const highlight = composeHighlightGifFrames(options);
  const liveStrip = await composeLiveStripGifFrames(options);
  return { highlight, liveStrip };
}
