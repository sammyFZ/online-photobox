export const MIN_GRID_COLS = 1;
export const MAX_GRID_COLS = 2;
export const MIN_GRID_ROWS = 1;
export const MAX_GRID_ROWS = 3;

export const GRID_OUTER_PADDING = 48;
export const GRID_GAP = 28;
export const GRID_FOOTER_HEIGHT = 140;

export const LIVE_STRIP_MAX_WIDTH = 440;
export const LIVE_STRIP_MAX_HEIGHT = 720;

export type GridCols = 1 | 2;
export type GridRows = 1 | 2 | 3;

export interface GridPreset {
  id: `${GridCols}x${GridRows}`;
  cols: GridCols;
  rows: GridRows;
  poseCount: number;
  label: string;
}

export const GRID_PRESETS: readonly GridPreset[] = [
  { id: "1x1", cols: 1, rows: 1, poseCount: 1, label: "Single Portrait" },
  { id: "1x2", cols: 1, rows: 2, poseCount: 2, label: "2-Strip Vertikal" },
  { id: "1x3", cols: 1, rows: 3, poseCount: 3, label: "3-Strip Klasik" },
  { id: "2x1", cols: 2, rows: 1, poseCount: 2, label: "2-Strip Horizontal" },
  { id: "2x2", cols: 2, rows: 2, poseCount: 4, label: "2×2 Grid" },
  { id: "2x3", cols: 2, rows: 3, poseCount: 6, label: "2×3 Full Grid" },
] as const;

export const DEFAULT_GRID: { cols: GridCols; rows: GridRows } = {
  cols: 2,
  rows: 2,
};

export interface GridSlotRect {
  index: number;
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GridLayoutResult {
  cols: GridCols;
  rows: GridRows;
  poseCount: number;
  slotWidth: number;
  slotHeight: number;
  outerPadding: number;
  gap: number;
  footerHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  slots: GridSlotRect[];
  liveStrip: {
    scale: number;
    width: number;
    height: number;
  };
}

export function isValidGridDimensions(
  cols: number,
  rows: number,
): cols is GridCols {
  return (
    Number.isInteger(cols) &&
    Number.isInteger(rows) &&
    cols >= MIN_GRID_COLS &&
    cols <= MAX_GRID_COLS &&
    rows >= MIN_GRID_ROWS &&
    rows <= MAX_GRID_ROWS
  );
}

/**
 * Menghitung koordinat slot row-major (kiri ke kanan, atas ke bawah),
 * dimensi strip.png, serta dimensi proporsional live-strip.gif (<= 440x720 px).
 */
export function computeGridLayout(
  cols: number,
  rows: number,
): GridLayoutResult {
  if (!isValidGridDimensions(cols, rows)) {
    throw new RangeError(
      `Dimensi grid tidak valid: ${cols}x${rows}. Batas yang diizinkan adalah 1x1 sampai 2x3.`,
    );
  }

  const typedCols = cols as GridCols;
  const typedRows = rows as GridRows;
  const slotWidth = typedCols === 1 ? 960 : 560;
  const slotHeight = Math.round((slotWidth * 3) / 4);

  const canvasWidth =
    GRID_OUTER_PADDING * 2 +
    typedCols * slotWidth +
    (typedCols - 1) * GRID_GAP;
  const canvasHeight =
    GRID_OUTER_PADDING * 2 +
    typedRows * slotHeight +
    (typedRows - 1) * GRID_GAP +
    GRID_FOOTER_HEIGHT;

  const slots: GridSlotRect[] = [];
  for (let row = 0; row < typedRows; row += 1) {
    for (let col = 0; col < typedCols; col += 1) {
      slots.push({
        index: row * typedCols + col,
        row,
        col,
        x: GRID_OUTER_PADDING + col * (slotWidth + GRID_GAP),
        y: GRID_OUTER_PADDING + row * (slotHeight + GRID_GAP),
        width: slotWidth,
        height: slotHeight,
      });
    }
  }

  const scale = Math.min(
    LIVE_STRIP_MAX_WIDTH / canvasWidth,
    LIVE_STRIP_MAX_HEIGHT / canvasHeight,
    1,
  );

  return {
    cols: typedCols,
    rows: typedRows,
    poseCount: typedCols * typedRows,
    slotWidth,
    slotHeight,
    outerPadding: GRID_OUTER_PADDING,
    gap: GRID_GAP,
    footerHeight: GRID_FOOTER_HEIGHT,
    canvasWidth,
    canvasHeight,
    slots,
    liveStrip: {
      scale,
      width: Math.min(LIVE_STRIP_MAX_WIDTH, Math.round(canvasWidth * scale)),
      height: Math.min(LIVE_STRIP_MAX_HEIGHT, Math.round(canvasHeight * scale)),
    },
  };
}
