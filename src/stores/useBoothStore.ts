import { create } from "zustand";
import {
  type BackgroundCategory,
  DEFAULT_BACKGROUND_ID,
} from "@/lib/canvas/backgrounds";
import {
  DEFAULT_FRAME_STYLE_ID,
  type FrameStyleId,
} from "@/lib/canvas/frame-styles";
import {
  DEFAULT_GRID,
  type GridCols,
  type GridRows,
} from "@/lib/canvas/grid-layout";

export type BoothStep = 1 | 2 | 3 | 4;
export type BoothMode = "solo" | "duo";
export type BoothRole = "host" | "guest";
export type BoothFilter = "normal" | "bw" | "warm-vintage" | "soft-pastel";
export type CaptureStatus =
  | "idle"
  | "countdown"
  | "capturing"
  | "review"
  | "processing"
  | "completed";

export interface BoothTransforms {
  mirror: boolean;
  scale: number;
  offsetX: number;
  offsetY: number;
  bgRemovalEnabled: boolean;
  swapPositions: boolean;
}

export interface BoothState {
  step: BoothStep;
  mode: BoothMode;
  roomCode: string | null;
  role: BoothRole;
  gridCols: GridCols;
  gridRows: GridRows;
  frameStyle: FrameStyleId;
  bgType: BackgroundCategory | "custom";
  bgValue: string;
  filter: BoothFilter;
  sessionRemainingSec: number;
  captureStatus: CaptureStatus;
  currentPoseIndex: number;
  transforms: BoothTransforms;
  processingProgress: number;

  setStep: (step: BoothStep) => void;
  setMode: (mode: BoothMode) => void;
  setRoom: (roomCode: string | null, role?: BoothRole) => void;
  setGrid: (cols: GridCols, rows: GridRows) => void;
  setFrameStyle: (frameStyle: FrameStyleId) => void;
  setBackground: (bgType: BackgroundCategory | "custom", bgValue: string) => void;
  setFilter: (filter: BoothFilter) => void;
  setSessionRemainingSec: (sec: number) => void;
  setCaptureStatus: (status: CaptureStatus) => void;
  setCurrentPoseIndex: (index: number) => void;
  updateTransforms: (partial: Partial<BoothTransforms>) => void;
  setProcessingProgress: (percent: number) => void;
  resetBooth: () => void;
}

const INITIAL_TRANSFORMS: BoothTransforms = {
  mirror: true,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  bgRemovalEnabled: true,
  swapPositions: false,
};

const INITIAL_STATE = {
  step: 1 as BoothStep,
  mode: "duo" as BoothMode,
  roomCode: null as string | null,
  role: "host" as BoothRole,
  gridCols: DEFAULT_GRID.cols,
  gridRows: DEFAULT_GRID.rows,
  frameStyle: DEFAULT_FRAME_STYLE_ID,
  bgType: "motif" as BackgroundCategory | "custom",
  bgValue: DEFAULT_BACKGROUND_ID as string,
  filter: "normal" as BoothFilter,
  sessionRemainingSec: 300,
  captureStatus: "idle" as CaptureStatus,
  currentPoseIndex: 0,
  transforms: INITIAL_TRANSFORMS,
  processingProgress: 0,
};

/**
 * Serializable UI state ONLY.
 * DILARANG menyimpan ImageBitmap, HTMLCanvasElement, atau Base64 gambar besar di sini
 * (gunakan src/lib/canvas/cutout-store.ts untuk memori cutout).
 */
export const useBoothStore = create<BoothState>((set) => ({
  ...INITIAL_STATE,

  setStep: (step) => set({ step }),
  setMode: (mode) => set({ mode }),
  setRoom: (roomCode, role = "host") => set({ roomCode, role }),
  setGrid: (gridCols, gridRows) => set({ gridCols, gridRows }),
  setFrameStyle: (frameStyle) => set({ frameStyle }),
  setBackground: (bgType, bgValue) => set({ bgType, bgValue }),
  setFilter: (filter) => set({ filter }),
  setSessionRemainingSec: (sec) =>
    set({ sessionRemainingSec: Math.max(0, Math.min(300, Math.round(sec))) }),
  setCaptureStatus: (captureStatus) => set({ captureStatus }),
  setCurrentPoseIndex: (currentPoseIndex) =>
    set({ currentPoseIndex: Math.max(0, currentPoseIndex) }),
  updateTransforms: (partial) =>
    set((state) => ({ transforms: { ...state.transforms, ...partial } })),
  setProcessingProgress: (percent) =>
    set({ processingProgress: Math.max(0, Math.min(100, Math.round(percent))) }),
  resetBooth: () =>
    set({
      ...INITIAL_STATE,
      transforms: { ...INITIAL_TRANSFORMS },
    }),
}));
