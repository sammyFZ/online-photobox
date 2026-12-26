import { describe, expect, it } from "vitest";
import {
  CATALOG_GRID_ORDER,
  filterFrameGridCombinations,
  getFrameSwatchStyle,
  getOrderedFrameGridCombinations,
  isValidRoomCode,
  normalizeRoomCode,
  paginateItems,
} from "@/lib/canvas/frame-catalog";
import { FRAME_STYLE_IDS } from "@/lib/canvas/frame-styles";

describe("frame-catalog", () => {
  it("builds 36 unique combinations ordered with 2x2 first for page 1", () => {
    expect(CATALOG_GRID_ORDER[0]).toBe("2x2");
    const combinations = getOrderedFrameGridCombinations();

    expect(combinations).toHaveLength(36);
    expect(new Set(combinations.map((item) => item.key)).size).toBe(36);

    const firstPage = combinations.slice(0, 6);
    expect(firstPage.every((item) => item.grid.id === "2x2")).toBe(true);
    expect(firstPage.map((item) => item.frame.id)).toEqual([...FRAME_STYLE_IDS]);
  });

  it("filters 36 combinations by grid size and category", () => {
    expect(filterFrameGridCombinations({ gridId: "1x3" })).toHaveLength(6);
    expect(filterFrameGridCombinations({ category: "Sakura" })).toHaveLength(
      12,
    );
    expect(
      filterFrameGridCombinations({ gridId: "2x2", category: "Retro" }),
    ).toHaveLength(2);
    expect(
      filterFrameGridCombinations({ gridId: "all", category: "Semua" }),
    ).toHaveLength(36);
  });

  it("paginates items safely and clamps out-of-range page numbers", () => {
    const combinations = getOrderedFrameGridCombinations();

    const page1 = paginateItems(combinations, 1, 6);
    expect(page1.page).toBe(1);
    expect(page1.totalPages).toBe(6);
    expect(page1.items).toHaveLength(6);
    expect(page1.hasPrev).toBe(false);
    expect(page1.hasNext).toBe(true);

    const clampedLow = paginateItems(combinations, 0, 6);
    expect(clampedLow.page).toBe(1);

    const clampedHigh = paginateItems(combinations, 99, 6);
    expect(clampedHigh.page).toBe(6);
    expect(clampedHigh.hasPrev).toBe(true);
    expect(clampedHigh.hasNext).toBe(false);

    const empty = paginateItems([], 2, 6);
    expect(empty.totalItems).toBe(0);
    expect(empty.totalPages).toBe(1);
    expect(empty.page).toBe(1);
    expect(empty.items).toEqual([]);
  });

  it("normalizes and validates SNAP-XXXX room codes", () => {
    expect(normalizeRoomCode("  #snap-7x9k ")).toBe("SNAP-7X9K");
    expect(isValidRoomCode("#snap-7x9k")).toBe(true);
    expect(isValidRoomCode("SNAP-2A9Z")).toBe(true);

    // Karakter ambigu 0, O, 1, I dilarang oleh kontrak
    expect(isValidRoomCode("SNAP-0O1I")).toBe(false);
    expect(isValidRoomCode("SNAP-7X9")).toBe(false);
    expect(isValidRoomCode("ROOM-7X9K")).toBe(false);
  });

  it("provides swatch styles for all 6 frame styles", () => {
    for (const id of FRAME_STYLE_IDS) {
      const style = getFrameSwatchStyle(id);
      expect(style.backgroundColor).toBeTruthy();
    }
  });
});
