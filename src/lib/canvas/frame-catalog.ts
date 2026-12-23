import type { CSSProperties } from "react";
import {
  FRAME_STYLES,
  type FrameCategory,
  type FrameGridCombination,
  type FrameStyleId,
} from "./frame-styles";
import { GRID_PRESETS, type GridPreset } from "./grid-layout";

/**
 * Urutan grid default di katalog `/create` agar halaman 1 menampilkan
 * 6 template untuk ukuran favorit `2x2` terlebih dahulu (sinkron Figma `13:782`).
 */
export const CATALOG_GRID_ORDER: readonly GridPreset["id"][] = [
  "2x2",
  "1x1",
  "1x2",
  "1x3",
  "2x1",
  "2x3",
] as const;

export const GRID_DESCRIPTIONS: Record<GridPreset["id"], string> = {
  "1x1": "1 Pose Tunggal • Cocok untuk foto profil",
  "1x2": "2 Pose Vertikal • Ringkas & cepat",
  "1x3": "3-Strip Klasik • Gaya photobox klasik",
  "2x1": "2 Pose Horizontal • Pas untuk berdua",
  "2x2": "4 Pose Seimbang • Favorit Duo & Solo",
  "2x3": "6 Pose Full Grid • Ekspresi maksimal",
};

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
  hasPrev: boolean;
  hasNext: boolean;
}

const ROOM_CODE_REGEX = /^SNAP-[A-Z2-9]{4}$/;

/**
 * Mengembalikan seluruh 36 kombinasi (6 ukuran grid x 6 template)
 * terurut berdasarkan `CATALOG_GRID_ORDER` dan `FRAME_STYLES`.
 */
export function getOrderedFrameGridCombinations(): FrameGridCombination[] {
  const gridById = new Map(GRID_PRESETS.map((preset) => [preset.id, preset]));
  const combinations: FrameGridCombination[] = [];

  for (const gridId of CATALOG_GRID_ORDER) {
    const grid = gridById.get(gridId);
    if (!grid) continue;

    for (const frame of FRAME_STYLES) {
      combinations.push({
        key: `${grid.id}:${frame.id}`,
        grid,
        frame,
      });
    }
  }

  return combinations;
}

/**
 * Menyaring 36 kombinasi berdasarkan ukuran grid dan/atau kategori template.
 */
export function filterFrameGridCombinations(options: {
  gridId?: GridPreset["id"] | "all";
  category?: "Semua" | FrameCategory;
}): FrameGridCombination[] {
  const { gridId = "all", category = "Semua" } = options;
  return getOrderedFrameGridCombinations().filter((combo) => {
    const matchesGrid = gridId === "all" || combo.grid.id === gridId;
    const matchesCategory =
      category === "Semua" || combo.frame.category === category;
    return matchesGrid && matchesCategory;
  });
}

/**
 * Memaginasi array item secara aman dengan clamping nomor halaman.
 */
export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): PaginatedResult<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const clampedPage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const start = (clampedPage - 1) * safePageSize;

  return {
    items: items.slice(start, start + safePageSize),
    page: clampedPage,
    totalPages,
    totalItems,
    hasPrev: clampedPage > 1,
    hasNext: clampedPage < totalPages,
  };
}

/**
 * Menormalisasi input kode room dari pengguna (hilangkan spasi dan awalan `#`, uppercase).
 */
export function normalizeRoomCode(raw: string): string {
  return raw.trim().replace(/^#+/, "").toUpperCase();
}

/**
 * Memvalidasi format kode room `SNAP-XXXX` tanpa karakter ambigu (0/O, 1/I).
 */
export function isValidRoomCode(raw: string): boolean {
  return ROOM_CODE_REGEX.test(normalizeRoomCode(raw));
}

/**
 * Mengembalikan gaya visual (background CSS / pola pixel) untuk setiap bingkai
 * agar pratinjau strip di Landing, Katalog, dan Create konsisten dengan aset SVG.
 */
export function getFrameSwatchStyle(id: FrameStyleId): CSSProperties {
  switch (id) {
    case "classic-pink":
      return { backgroundColor: "#FF9EC4" };
    case "y2k-checkered":
      return {
        backgroundColor: "#FFD1E3",
        backgroundImage: [
          "linear-gradient(45deg, #FF9EC4 25%, transparent 25%)",
          "linear-gradient(-45deg, #FF9EC4 25%, transparent 25%)",
          "linear-gradient(45deg, transparent 75%, #FF9EC4 75%)",
          "linear-gradient(-45deg, transparent 75%, #FF9EC4 75%)",
        ].join(", "),
        backgroundSize: "16px 16px",
        backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
      };
    case "sakura-stripes":
      return {
        backgroundColor: "#FFD1E3",
        backgroundImage:
          "repeating-linear-gradient(-45deg, #FFE066 0px, #FFE066 10px, #FFD1E3 10px, #FFD1E3 20px)",
      };
    case "arcade-gold":
      return { backgroundColor: "#FFE066" };
    case "mint-soda":
      return { backgroundColor: "#B9F6D8" };
    case "minimal-berry":
      return { backgroundColor: "#2A121F" };
  }
}
