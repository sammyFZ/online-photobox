/**
 * Helper murni & komposisi kanvas untuk Mode Duo (`/room/[code]`).
 * Menggabungkan 2 feed kamera (Host & Tamu) secara split 50/50 berdampingan
 * dengan dukungan `swapPositions`, `mirror`, dan `scale` per peserta.
 */

export interface DuoSlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DuoSlotLayout {
  hostRect: DuoSlotRect;
  guestRect: DuoSlotRect;
  dividerX: number;
}

export interface ParticipantVisualTransform {
  mirror: boolean;
  scale: number;
  offsetX?: number;
  offsetY?: number;
}

export interface CoverCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Menghitung area kiri & kanan 50/50 untuk Host dan Tamu sesuai flag `swapPositions`.
 * - `swapPositions = false` (default): Host di kiri, Tamu di kanan.
 * - `swapPositions = true`: Tamu di kiri, Host di kanan.
 */
export function computeDuoSlotRects(
  width: number,
  height: number,
  swapPositions: boolean,
): DuoSlotLayout {
  const safeW = Math.max(2, Math.round(width));
  const safeH = Math.max(2, Math.round(height));
  const leftW = Math.floor(safeW / 2);
  const rightW = safeW - leftW;

  const leftRect: DuoSlotRect = { x: 0, y: 0, width: leftW, height: safeH };
  const rightRect: DuoSlotRect = {
    x: leftW,
    y: 0,
    width: rightW,
    height: safeH,
  };

  return swapPositions
    ? { hostRect: rightRect, guestRect: leftRect, dividerX: leftW }
    : { hostRect: leftRect, guestRect: rightRect, dividerX: leftW };
}

/**
 * Menghitung kotak crop `object-cover` terpusat dari sumber video/kanvas ke slot target,
 * sekaligus memperhitungkan zoom `scale` (`1.0`..`1.6`).
 */
export function computeCoverCrop(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  scale = 1,
): CoverCropRect {
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) {
    return { sx: 0, sy: 0, sw: Math.max(1, srcW), sh: Math.max(1, srcH) };
  }

  const clampedScale = Math.max(1, Math.min(2.5, Number.isFinite(scale) ? scale : 1));
  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;

  let baseW = srcW;
  let baseH = srcH;
  if (srcRatio > dstRatio) {
    baseW = srcH * dstRatio;
  } else {
    baseH = srcW / dstRatio;
  }

  const sw = baseW / clampedScale;
  const sh = baseH / clampedScale;
  const sx = (srcW - sw) / 2;
  const sy = (srcH - sh) / 2;

  return { sx, sy, sw, sh };
}

function getSourceDimensions(
  source: HTMLVideoElement | HTMLCanvasElement | null,
): { width: number; height: number } | null {
  if (!source) return null;
  if (source instanceof HTMLVideoElement) {
    if (source.readyState < 2 || source.videoWidth <= 0 || source.videoHeight <= 0) {
      return null;
    }
    return { width: source.videoWidth, height: source.videoHeight };
  }
  if (source.width <= 0 || source.height <= 0) return null;
  return { width: source.width, height: source.height };
}

function drawPlaceholderSlot(
  ctx: CanvasRenderingContext2D,
  rect: DuoSlotRect,
  label: string,
): void {
  ctx.save();
  ctx.fillStyle = "#FFE4EE";
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

  // Pola kotak sakura halus
  const tile = 16;
  ctx.fillStyle = "#FFD1E3";
  for (let y = rect.y; y < rect.y + rect.height; y += tile * 2) {
    for (let x = rect.x; x < rect.x + rect.width; x += tile * 2) {
      ctx.fillRect(x, y, tile, tile);
      ctx.fillRect(x + tile, y + tile, tile, tile);
    }
  }

  ctx.fillStyle = "#2A121F";
  ctx.font = `700 ${Math.max(12, Math.round(rect.width * 0.06))}px monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, rect.x + rect.width / 2, rect.y + rect.height / 2);
  ctx.restore();
}

/**
 * Menggambar satu feed video/kanvas ke dalam slot separuh Duo dengan clip, mirror, & zoom.
 */
export function drawSourceIntoDuoSlot(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLCanvasElement | null,
  rect: DuoSlotRect,
  transform: ParticipantVisualTransform,
  fallbackLabel: string,
): void {
  const dims = getSourceDimensions(source);
  if (!source || !dims) {
    drawPlaceholderSlot(ctx, rect, fallbackLabel);
    return;
  }

  const crop = computeCoverCrop(
    dims.width,
    dims.height,
    rect.width,
    rect.height,
    transform.scale,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.width, rect.height);
  ctx.clip();

  const offsetX = transform.offsetX ?? 0;
  const offsetY = transform.offsetY ?? 0;

  if (transform.mirror) {
    ctx.translate(rect.x + rect.width, rect.y);
    ctx.scale(-1, 1);
    ctx.drawImage(
      source,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      -offsetX,
      offsetY,
      rect.width,
      rect.height,
    );
  } else {
    ctx.drawImage(
      source,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      rect.x + offsetX,
      rect.y + offsetY,
      rect.width,
      rect.height,
    );
  }

  ctx.restore();
}

export interface ComposeDuoFrameParams {
  hostSource: HTMLVideoElement | HTMLCanvasElement | null;
  guestSource: HTMLVideoElement | HTMLCanvasElement | null;
  hostTransform: ParticipantVisualTransform;
  guestTransform: ParticipantVisualTransform;
  swapPositions: boolean;
}

/**
 * Merender komposisi gabungan 2 peserta (Host + Tamu) ke dalam 1 kanvas 4:3.
 */
export function composeDuoFrameToCanvas(
  canvas: HTMLCanvasElement,
  params: ComposeDuoFrameParams,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const { hostRect, guestRect } = computeDuoSlotRects(
    canvas.width,
    canvas.height,
    params.swapPositions,
  );

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawSourceIntoDuoSlot(
    ctx,
    params.hostSource,
    hostRect,
    params.hostTransform,
    "HOST",
  );
  drawSourceIntoDuoSlot(
    ctx,
    params.guestSource,
    guestRect,
    params.guestTransform,
    "TAMU",
  );
}

/**
 * Menangkap 1 frame gabungan Duo menjadi `ImageBitmap` siap simpan ke `cutoutStore`,
 * dan langsung melepaskan kanvas scratch GPU (`width = 0; height = 0`).
 */
export async function captureDuoCompositeBitmap(
  width: number,
  height: number,
  params: ComposeDuoFrameParams,
): Promise<ImageBitmap> {
  const scratch = document.createElement("canvas");
  scratch.width = width;
  scratch.height = height;
  try {
    composeDuoFrameToCanvas(scratch, params);
    return await createImageBitmap(scratch);
  } finally {
    scratch.width = 0;
    scratch.height = 0;
  }
}
