"use client";

import Link from "next/link";
import { useState } from "react";
import { StripPreview } from "@/components/studio/StripPreview";
import { PixelReveal } from "@/components/ui/PixelReveal";
import type { FrameStyleId } from "@/lib/canvas/frame-styles";
import { getGifSamplingConfig } from "@/lib/canvas/gif-duration";
import {
  GRID_PRESETS,
  type GridCols,
  type GridPreset,
  type GridRows,
} from "@/lib/canvas/grid-layout";

/**
 * 4 opsi gaya bingkai yang ditampilkan langsung di Landing Page
 * sesuai desain Figma `13:2` (Keputusan A2).
 */
const LANDING_FRAME_OPTIONS: readonly {
  id: FrameStyleId;
  label: string;
  swatchHex: string;
}[] = [
  { id: "classic-pink", label: "Classic Pink", swatchHex: "#FF9EC4" },
  { id: "y2k-checkered", label: "Y2K Checkered", swatchHex: "#FFD1E3" },
  { id: "arcade-gold", label: "Sakura Retro", swatchHex: "#FFE066" },
  { id: "minimal-berry", label: "Minimal Berry", swatchHex: "#2A121F" },
] as const;

const GRID_READOUT_DETAIL: Record<GridPreset["id"], string> = {
  "1x1": "1 Pose Tunggal untuk Profil",
  "1x2": "2 Pose Vertikal Ringkas",
  "1x3": "3-Strip Photobox Klasik",
  "2x1": "2 Pose Horizontal untuk Berdua",
  "2x2": "4 Pose Seimbang untuk Berdua",
  "2x3": "6 Pose Full Grid Maksimal",
};

const DEFAULT_LANDING_GRID: GridPreset = {
  id: "2x2",
  cols: 2,
  rows: 2,
  poseCount: 4,
  label: "2×2 Grid",
};

/**
 * Widget interaktif "PILIHAN STRIP & TEMPLATE" pada Landing Page (`/#pilihan-strip`).
 */
export function LandingStripShowcase() {
  const [selectedGrid, setSelectedGrid] = useState<GridPreset>(
    GRID_PRESETS.find((g) => g.id === "2x2") ?? DEFAULT_LANDING_GRID,
  );
  const [selectedFrame, setSelectedFrame] = useState<FrameStyleId>("classic-pink");

  const activeFrameOption =
    LANDING_FRAME_OPTIONS.find((item) => item.id === selectedFrame) ??
    LANDING_FRAME_OPTIONS[0]!;

  const gifConfig = getGifSamplingConfig(selectedGrid.poseCount);
  const gifSeconds = (gifConfig.highlightDurationMs / 1000).toFixed(1);

  return (
    <PixelReveal
      variant="pop"
      className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12"
    >
      {/* Kiri: Pratinjau Strip Interaktif */}
      <div className="flex justify-center lg:col-span-5">
        <StripPreview
          key={`${selectedGrid.id}-${selectedFrame}`}
          gridCols={selectedGrid.cols as GridCols}
          gridRows={selectedGrid.rows as GridRows}
          frameStyle={selectedFrame}
          mode="placeholders"
          footerLeft={activeFrameOption.label.toUpperCase()}
          footerRight={`${selectedGrid.cols}×${selectedGrid.rows} GRID`}
          animateChange
          className="shadow-pixel-lg"
        />
      </div>

      {/* Kanan: Kontrol Pilihan Grid & Gaya Bingkai */}
      <div className="flex flex-col gap-6 lg:col-span-7">
        <div className="space-y-1">
          <h2 className="font-headline text-[24px] leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-[28px]">
            PILIHAN STRIP &amp; TEMPLATE
          </h2>
          <p className="max-w-xl text-sm font-medium leading-relaxed text-on-surface-muted">
            Coba langsung kombinasi ukuran grid dan gaya bingkai di samping sebelum memulai sesi fotomu.
          </p>
        </div>

        {/* 1. Pilih Ukuran Grid */}
        <div className="space-y-2">
          <p className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
            1. PILIH UKURAN GRID (1–6 POSE)
          </p>
          <div
            role="group"
            aria-label="Pilih ukuran grid strip"
            className="flex flex-wrap gap-2"
          >
            {GRID_PRESETS.map((preset) => {
              const isActive = preset.id === selectedGrid.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedGrid(preset)}
                  className={`btn-arcade min-h-[44px] px-4 py-2 font-headline text-xs tracking-[0.05em] text-on-surface ${
                    isActive
                      ? "bg-secondary font-bold shadow-pixel-sm"
                      : "bg-surface-elevated"
                  }`}
                >
                  {preset.cols}×{preset.rows}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Pilih Gaya Bingkai */}
        <div className="space-y-2">
          <p className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
            2. PILIH GAYA BINGKAI
          </p>
          <div
            role="group"
            aria-label="Pilih gaya bingkai foto"
            className="flex flex-wrap gap-3"
          >
            {LANDING_FRAME_OPTIONS.map((option) => {
              const isActive = option.id === selectedFrame;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedFrame(option.id)}
                  className={`btn-arcade inline-flex min-h-[44px] items-center gap-2 bg-surface-elevated px-4 py-2.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface ${
                    isActive ? "shadow-pixel-sm ring-2 ring-primary ring-offset-1" : ""
                  }`}
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: option.swatchHex }}
                    className="h-4 w-4 shrink-0 border border-border-strong"
                  />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Readout & Link ke Katalog Lengkap */}
        <div className="flex flex-col items-start justify-between gap-3 border-t-2 border-dashed border-border-strong pt-3 sm:flex-row sm:items-center">
          <p className="text-sm font-medium text-on-surface">
            <strong className="font-bold">{selectedGrid.label}</strong> —{" "}
            {GRID_READOUT_DETAIL[selectedGrid.id]} • GIF {gifSeconds} dtk
          </p>

          <Link
            href="/templates"
            className="inline-flex min-h-[44px] items-center font-headline text-xs tracking-[0.05em] text-on-surface underline decoration-2 underline-offset-4 hover:text-primary"
          >
            Lihat Semua Detail Strip
          </Link>
        </div>
      </div>
    </PixelReveal>
  );
}
