import { GRID_PRESETS, type GridPreset } from "./grid-layout";

export const FRAME_STYLE_IDS = [
  "classic-pink",
  "y2k-checkered",
  "sakura-stripes",
  "arcade-gold",
  "mint-soda",
  "minimal-berry",
] as const;

export type FrameStyleId = (typeof FRAME_STYLE_IDS)[number];

export type FrameCategory = "Sakura" | "Retro" | "Minimalis";

export interface FrameStyleMeta {
  id: FrameStyleId;
  name: string;
  category: FrameCategory;
  assetPath: `/frames/${FrameStyleId}.svg`;
  accentColor: string;
  borderColor: string;
  footerBg: string;
  footerTextColor: string;
}

export const DEFAULT_FRAME_STYLE_ID: FrameStyleId = "classic-pink";

export const FRAME_STYLES: readonly FrameStyleMeta[] = [
  {
    id: "classic-pink",
    name: "Classic Pink",
    category: "Sakura",
    assetPath: "/frames/classic-pink.svg",
    accentColor: "#FF9EC4",
    borderColor: "#2A121F",
    footerBg: "#FFE4EE",
    footerTextColor: "#2A121F",
  },
  {
    id: "y2k-checkered",
    name: "Y2K Checkered",
    category: "Retro",
    assetPath: "/frames/y2k-checkered.svg",
    accentColor: "#D41E6C",
    borderColor: "#2A121F",
    footerBg: "#FFD1E3",
    footerTextColor: "#2A121F",
  },
  {
    id: "sakura-stripes",
    name: "Sakura Lemonade",
    category: "Sakura",
    assetPath: "/frames/sakura-stripes.svg",
    accentColor: "#FFE066",
    borderColor: "#2A121F",
    footerBg: "#FFF5F8",
    footerTextColor: "#2A121F",
  },
  {
    id: "arcade-gold",
    name: "Arcade Gold",
    category: "Retro",
    assetPath: "/frames/arcade-gold.svg",
    accentColor: "#FFE066",
    borderColor: "#2A121F",
    footerBg: "#2A121F",
    footerTextColor: "#FFE066",
  },
  {
    id: "mint-soda",
    name: "Mint Soda Pop",
    category: "Minimalis",
    assetPath: "/frames/mint-soda.svg",
    accentColor: "#B9F6D8",
    borderColor: "#2A121F",
    footerBg: "#B9F6D8",
    footerTextColor: "#2A121F",
  },
  {
    id: "minimal-berry",
    name: "Minimal Berry",
    category: "Minimalis",
    assetPath: "/frames/minimal-berry.svg",
    accentColor: "#D41E6C",
    borderColor: "#2A121F",
    footerBg: "#FFFFFF",
    footerTextColor: "#2A121F",
  },
] as const;

export const FRAME_CATEGORIES: readonly ("Semua" | FrameCategory)[] = [
  "Semua",
  "Sakura",
  "Retro",
  "Minimalis",
] as const;

const FRAME_STYLE_ID_SET = new Set<string>(FRAME_STYLE_IDS);

export function isFrameStyleId(value: string): value is FrameStyleId {
  return FRAME_STYLE_ID_SET.has(value);
}

export function getFrameStyleById(id: FrameStyleId): FrameStyleMeta {
  const found = FRAME_STYLES.find((style) => style.id === id);
  if (!found) {
    throw new RangeError(`Template bingkai tidak ditemukan: ${id}`);
  }
  return found;
}

export function getFrameStylesByCategory(
  category: "Semua" | FrameCategory,
): FrameStyleMeta[] {
  if (category === "Semua") {
    return [...FRAME_STYLES];
  }
  return FRAME_STYLES.filter((style) => style.category === category);
}

export interface FrameGridCombination {
  key: `${GridPreset["id"]}:${FrameStyleId}`;
  grid: GridPreset;
  frame: FrameStyleMeta;
}

/**
 * Menghasilkan seluruh 36 kombinasi (6 ukuran grid x 6 template bingkai).
 */
export function getAllFrameGridCombinations(): FrameGridCombination[] {
  const combinations: FrameGridCombination[] = [];
  for (const frame of FRAME_STYLES) {
    for (const grid of GRID_PRESETS) {
      combinations.push({
        key: `${grid.id}:${frame.id}`,
        grid,
        frame,
      });
    }
  }
  return combinations;
}
