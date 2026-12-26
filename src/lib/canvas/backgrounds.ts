export const BACKGROUND_PRESET_IDS = [
  "sakura-dots",
  "checker-pink",
  "arcade-grid",
  "starry-night",
  "sunset-sky",
  "butter-yellow",
  "fresh-mint",
  "sakura-pink",
  "soft-sakura",
  "studio-white",
] as const;

export type BackgroundPresetId = (typeof BACKGROUND_PRESET_IDS)[number];

export type BackgroundCategory = "motif" | "solid";

export type BackgroundId = BackgroundPresetId | `#${string}`;

export interface BackgroundPreset {
  id: BackgroundPresetId;
  name: string;
  category: BackgroundCategory;
  previewHex: string;
  description: string;
}

export const DEFAULT_BACKGROUND_ID: BackgroundPresetId = "sakura-dots";

export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const BACKGROUND_PRESETS: readonly BackgroundPreset[] = [
  // 5 Motif Arcade
  {
    id: "sakura-dots",
    name: "Sakura Dots",
    category: "motif",
    previewHex: "#FFF5F8",
    description: "Dasar #FFF5F8 dengan titik radial #F2B6CE tiap 16 px.",
  },
  {
    id: "checker-pink",
    name: "Checker Pink",
    category: "motif",
    previewHex: "#FFD1E3",
    description: "Papan catur #FFE4EE & #FFD1E3 ukuran kotak 24 px.",
  },
  {
    id: "arcade-grid",
    name: "Arcade Grid",
    category: "motif",
    previewHex: "#FFE4EE",
    description: "Dasar #FFF5F8 dengan garis kisi pixel 1 px warna #F2B6CE.",
  },
  {
    id: "starry-night",
    name: "Malam Bintang",
    category: "motif",
    previewHex: "#2A121F",
    description: "Dasar #2A121F dengan bintang pixel kotak #FFE066 & #FF9EC4.",
  },
  {
    id: "sunset-sky",
    name: "Langit Senja",
    category: "motif",
    previewHex: "#FF9EC4",
    description: "Pita warna pixel bertingkat #FFD1E3 -> #FF9EC4 -> #FFE066.",
  },
  // 5 Warna Polos
  {
    id: "butter-yellow",
    name: "Kuning Butter",
    category: "solid",
    previewHex: "#FFE066",
    description: "Warna solid #FFE066.",
  },
  {
    id: "fresh-mint",
    name: "Mint Segar",
    category: "solid",
    previewHex: "#B9F6D8",
    description: "Warna solid #B9F6D8.",
  },
  {
    id: "sakura-pink",
    name: "Pink Sakura",
    category: "solid",
    previewHex: "#FF9EC4",
    description: "Warna solid #FF9EC4.",
  },
  {
    id: "soft-sakura",
    name: "Sakura Lembut",
    category: "solid",
    previewHex: "#FFE4EE",
    description: "Warna solid #FFE4EE.",
  },
  {
    id: "studio-white",
    name: "Studio Putih",
    category: "solid",
    previewHex: "#FFFFFF",
    description: "Warna solid #FFFFFF.",
  },
] as const;

const BACKGROUND_PRESET_ID_SET = new Set<string>(BACKGROUND_PRESET_IDS);

export function isBackgroundPresetId(
  value: string,
): value is BackgroundPresetId {
  return BACKGROUND_PRESET_ID_SET.has(value);
}

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_REGEX.test(value);
}

export function isValidBackgroundId(value: string): value is BackgroundId {
  return isBackgroundPresetId(value) || isValidHexColor(value);
}

export function getBackgroundPresetById(
  id: BackgroundPresetId,
): BackgroundPreset {
  const found = BACKGROUND_PRESETS.find((preset) => preset.id === id);
  if (!found) {
    throw new RangeError(`Preset latar tidak ditemukan: ${id}`);
  }
  return found;
}

/**
 * Subset minimal dari CanvasRenderingContext2D / OffscreenCanvasRenderingContext2D
 * agar fungsi render latar dapat dipakai di browser, Web Worker, maupun unit test.
 */
export interface Canvas2DFillContext {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  beginPath: () => void;
  arc: (x: number, y: number, radius: number, startAngle: number, endAngle: number) => void;
  fill: () => void;
  createPattern?: (
    image: CanvasImageSource,
    repetition: string | null,
  ) => CanvasPattern | null;
}

// Cache offscreen tile untuk pattern berulang agar render motif O(1) (1 draw call)
const cachedPatternTiles = new Map<string, HTMLCanvasElement>();

function getOrCreateTilePattern(
  ctx: Canvas2DFillContext,
  key: string,
  tileW: number,
  tileH: number,
  drawTile: (tCtx: CanvasRenderingContext2D) => void,
): CanvasPattern | null {
  if (
    typeof document === "undefined" ||
    typeof ctx.createPattern !== "function"
  ) {
    return null;
  }

  let tile = cachedPatternTiles.get(key);
  if (!tile) {
    tile = document.createElement("canvas");
    tile.width = tileW;
    tile.height = tileH;
    const tCtx = tile.getContext("2d");
    if (!tCtx) return null;
    drawTile(tCtx);
    cachedPatternTiles.set(key, tile);
  }

  return ctx.createPattern(tile, "repeat");
}

// Koordinat bintang deterministik (dalam rasio 0..1) agar tidak berkedip di Dual-GIF
const STAR_POSITIONS: readonly { rx: number; ry: number; size: number; color: string }[] = [
  { rx: 0.08, ry: 0.12, size: 6, color: "#FFE066" },
  { rx: 0.19, ry: 0.28, size: 4, color: "#FF9EC4" },
  { rx: 0.31, ry: 0.10, size: 6, color: "#FFE066" },
  { rx: 0.44, ry: 0.22, size: 4, color: "#FF9EC4" },
  { rx: 0.58, ry: 0.14, size: 8, color: "#FFE066" },
  { rx: 0.72, ry: 0.26, size: 4, color: "#FF9EC4" },
  { rx: 0.86, ry: 0.11, size: 6, color: "#FFE066" },
  { rx: 0.12, ry: 0.52, size: 4, color: "#FF9EC4" },
  { rx: 0.27, ry: 0.68, size: 6, color: "#FFE066" },
  { rx: 0.49, ry: 0.56, size: 4, color: "#FF9EC4" },
  { rx: 0.66, ry: 0.72, size: 6, color: "#FFE066" },
  { rx: 0.82, ry: 0.48, size: 4, color: "#FF9EC4" },
  { rx: 0.91, ry: 0.78, size: 6, color: "#FFE066" },
  { rx: 0.06, ry: 0.84, size: 6, color: "#FFE066" },
  { rx: 0.39, ry: 0.88, size: 4, color: "#FF9EC4" },
  { rx: 0.75, ry: 0.90, size: 4, color: "#FF9EC4" },
];

/**
 * Menggambar Layer 0 (Latar Pilihan Langkah 3) secara prosedural di <canvas>.
 * 100% same-origin / bebas error CORS tainted canvas.
 */
export function drawBackgroundToCanvas(
  ctx: Canvas2DFillContext,
  width: number,
  height: number,
  backgroundId: string,
): void {
  if (!isValidBackgroundId(backgroundId)) {
    throw new RangeError(`ID latar tidak valid: ${backgroundId}`);
  }

  if (isValidHexColor(backgroundId)) {
    ctx.fillStyle = backgroundId;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  switch (backgroundId) {
    case "sakura-dots": {
      const pattern = getOrCreateTilePattern(ctx, "sakura-dots", 16, 16, (tCtx) => {
        tCtx.fillStyle = "#FFF5F8";
        tCtx.fillRect(0, 0, 16, 16);
        tCtx.fillStyle = "#F2B6CE";
        tCtx.beginPath();
        tCtx.arc(8, 8, 1.5, 0, Math.PI * 2);
        tCtx.fill();
      });
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
        return;
      }
      ctx.fillStyle = "#FFF5F8";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#F2B6CE";
      const step = 16;
      for (let y = 8; y < height; y += step) {
        for (let x = 8; x < width; x += step) {
          ctx.fillRect(x - 1, y - 1, 3, 3);
        }
      }
      return;
    }

    case "checker-pink": {
      const size = 24;
      const pattern = getOrCreateTilePattern(
        ctx,
        "checker-pink",
        size * 2,
        size * 2,
        (tCtx) => {
          tCtx.fillStyle = "#FFE4EE";
          tCtx.fillRect(0, 0, size, size);
          tCtx.fillRect(size, size, size, size);
          tCtx.fillStyle = "#FFD1E3";
          tCtx.fillRect(size, 0, size, size);
          tCtx.fillRect(0, size, size, size);
        },
      );
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
        return;
      }
      for (let y = 0; y < height; y += size) {
        for (let x = 0; x < width; x += size) {
          const isEven = (Math.floor(x / size) + Math.floor(y / size)) % 2 === 0;
          ctx.fillStyle = isEven ? "#FFE4EE" : "#FFD1E3";
          ctx.fillRect(x, y, size, size);
        }
      }
      return;
    }

    case "arcade-grid": {
      const step = 20;
      const pattern = getOrCreateTilePattern(
        ctx,
        "arcade-grid",
        step,
        step,
        (tCtx) => {
          tCtx.fillStyle = "#FFF5F8";
          tCtx.fillRect(0, 0, step, step);
          tCtx.fillStyle = "#F2B6CE";
          tCtx.fillRect(0, 0, 1, step);
          tCtx.fillRect(0, 0, step, 1);
        },
      );
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
        return;
      }
      ctx.fillStyle = "#FFF5F8";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#F2B6CE";
      for (let x = 0; x < width; x += step) {
        ctx.fillRect(x, 0, 1, height);
      }
      for (let y = 0; y < height; y += step) {
        ctx.fillRect(0, y, width, 1);
      }
      return;
    }

    case "starry-night": {
      ctx.fillStyle = "#2A121F";
      ctx.fillRect(0, 0, width, height);
      for (const star of STAR_POSITIONS) {
        ctx.fillStyle = star.color;
        ctx.fillRect(
          Math.round(star.rx * width),
          Math.round(star.ry * height),
          star.size,
          star.size,
        );
      }
      return;
    }

    case "sunset-sky": {
      // Pita warna bertingkat tanpa blur (pixel bands)
      const band1 = Math.round(height / 3);
      const band2 = Math.round((height * 2) / 3);
      ctx.fillStyle = "#FFD1E3";
      ctx.fillRect(0, 0, width, band1);
      ctx.fillStyle = "#FF9EC4";
      ctx.fillRect(0, band1, width, band2 - band1);
      ctx.fillStyle = "#FFE066";
      ctx.fillRect(0, band2, width, height - band2);
      return;
    }

    case "butter-yellow":
      ctx.fillStyle = "#FFE066";
      ctx.fillRect(0, 0, width, height);
      return;

    case "fresh-mint":
      ctx.fillStyle = "#B9F6D8";
      ctx.fillRect(0, 0, width, height);
      return;

    case "sakura-pink":
      ctx.fillStyle = "#FF9EC4";
      ctx.fillRect(0, 0, width, height);
      return;

    case "soft-sakura":
      ctx.fillStyle = "#FFE4EE";
      ctx.fillRect(0, 0, width, height);
      return;

    case "studio-white":
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, height);
      return;
  }
}
