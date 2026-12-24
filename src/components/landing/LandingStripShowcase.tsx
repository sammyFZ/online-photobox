"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useState } from "react";
import { StripPreview } from "@/components/studio/StripPreview";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelReveal } from "@/components/ui/PixelReveal";
import { ScrollDepthLayer } from "@/components/ui/ScrollDepthLayer";
import type { FrameStyleId } from "@/lib/canvas/frame-styles";
import { getGifSamplingConfig } from "@/lib/canvas/gif-duration";
import {
  GRID_PRESETS,
  type GridCols,
  type GridPreset,
  type GridRows,
} from "@/lib/canvas/grid-layout";
import { SPRING_SNAPPY } from "@/lib/motion/presets";

const LANDING_FRAME_OPTIONS: readonly {
  id: FrameStyleId;
  label: string;
  swatchHex: string;
}[] = [
  { id: "classic-pink", label: "Classic Pink", swatchHex: "#FF9EC4" },
  { id: "y2k-checkered", label: "Y2K Checkered", swatchHex: "#FFD1E3" },
  { id: "arcade-gold", label: "Arcade Gold", swatchHex: "#FFE066" },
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
 * Default menampilkan Foto Demo asli agar langsung terasa nyata, disertai toggle
 * `Foto Demo` / `Layout Grid`, sliding active indicators, dan CTA langsung ke `/create`.
 */
export function LandingStripShowcase() {
  const [selectedGrid, setSelectedGrid] = useState<GridPreset>(
    GRID_PRESETS.find((g) => g.id === "2x2") ?? DEFAULT_LANDING_GRID,
  );
  const [selectedFrame, setSelectedFrame] = useState<FrameStyleId>("classic-pink");
  const [previewMode, setPreviewMode] = useState<"photos" | "placeholders">("photos");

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
      {/* Kiri: Pratinjau Strip Interaktif + Toggle Foto/Grid dengan Scroll Dispenser Depth */}
      <ScrollDepthLayer
        offsetPx={26}
        tiltDeg={-1.5}
        className="flex flex-col items-center gap-4 lg:col-span-5"
      >
        <div className="flex w-full flex-col items-center gap-4">
          <div
            role="group"
            aria-label="Mode tampilan pratinjau"
            className="inline-grid grid-cols-2 border-2 border-border-strong bg-surface-elevated p-0.5 shadow-pixel-sm"
          >
            {(
              [
                { id: "photos", label: "FOTO DEMO" },
                { id: "placeholders", label: "LAYOUT GRID" },
              ] as const
            ).map((tab) => {
              const isActive = previewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setPreviewMode(tab.id)}
                  className="relative min-h-[38px] cursor-pointer px-3.5 py-1.5 font-headline text-[11px] font-bold tracking-[0.06em] text-on-surface"
                >
                  {isActive ? (
                    <motion.span
                      layoutId="showcase-preview-mode"
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 bg-secondary"
                    />
                  ) : null}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex min-h-[280px] w-full items-center justify-center">
            <StripPreview
              gridCols={selectedGrid.cols as GridCols}
              gridRows={selectedGrid.rows as GridRows}
              frameStyle={selectedFrame}
              mode={previewMode}
              footerLeft={activeFrameOption.label.toUpperCase()}
              footerRight={`${selectedGrid.cols}×${selectedGrid.rows} GRID`}
              animateChange
              className="shadow-pixel-lg"
            />
          </div>
        </div>
      </ScrollDepthLayer>

      {/* Kanan: Kontrol Pilihan Grid & Gaya Bingkai */}
      <div className="flex flex-col gap-6 lg:col-span-7">
        <div className="space-y-1">
          <h2 className="font-headline text-[24px] leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-[28px]">
            PILIHAN STRIP &amp; TEMPLATE
          </h2>
          <p className="max-w-xl text-sm leading-relaxed font-medium text-on-surface-muted">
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
                  className={`btn-arcade relative min-h-[44px] bg-surface-elevated px-4 py-2 font-headline text-xs tracking-[0.05em] text-on-surface ${
                    isActive ? "font-bold shadow-pixel-sm" : ""
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="showcase-grid-active"
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 bg-secondary"
                    />
                  ) : null}
                  <span className="relative z-10">
                    {preset.cols}×{preset.rows}
                  </span>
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
            className="flex flex-wrap gap-2.5"
          >
            {LANDING_FRAME_OPTIONS.map((option) => {
              const isActive = option.id === selectedFrame;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedFrame(option.id)}
                  className={`btn-arcade relative inline-flex min-h-[44px] items-center gap-2 bg-surface-elevated px-4 py-2.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface ${
                    isActive ? "shadow-pixel-sm" : ""
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="showcase-frame-active"
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 bg-primary-container"
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: option.swatchHex }}
                    className="relative z-10 h-4 w-4 shrink-0 border border-border-strong"
                  />
                  <span className="relative z-10">{option.label}</span>
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="relative z-10 font-headline text-xs font-bold text-on-surface"
                    >
                      ✓
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Readout + Aksi Langsung */}
        <div className="flex flex-col gap-4 border-t-2 border-dashed border-border-strong pt-4">
          <p className="text-sm font-medium text-on-surface">
            <strong className="font-bold">{selectedGrid.label}</strong> —{" "}
            {GRID_READOUT_DETAIL[selectedGrid.id]} •{" "}
            <span className="font-mono font-semibold text-primary">
              GIF {gifSeconds} dtk
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <PixelButton
              href={`/create?grid=${selectedGrid.id}&frame=${selectedFrame}`}
              variant="primary"
              size="sm"
            >
              Pakai Kombinasi Ini →
            </PixelButton>

            <Link
              href="/templates"
              className="inline-flex min-h-[44px] items-center px-2 font-headline text-xs font-bold tracking-[0.05em] text-on-surface underline decoration-2 underline-offset-4 hover:text-primary"
            >
              Lihat Semua 6 Template
            </Link>
          </div>
        </div>
      </div>
    </PixelReveal>
  );
}
