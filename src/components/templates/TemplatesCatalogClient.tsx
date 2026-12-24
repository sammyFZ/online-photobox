"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { FrameMiniThumbnail, StripPreview } from "@/components/studio/StripPreview";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelReveal } from "@/components/ui/PixelReveal";
import { PixelWindow } from "@/components/ui/PixelWindow";
import { GRID_DESCRIPTIONS } from "@/lib/canvas/frame-catalog";
import {
  DEFAULT_FRAME_STYLE_ID,
  FRAME_CATEGORIES,
  getFrameStyleById,
  getFrameStylesByCategory,
  type FrameCategory,
  type FrameStyleId,
} from "@/lib/canvas/frame-styles";
import { getGifSamplingConfig } from "@/lib/canvas/gif-duration";
import {
  GRID_PRESETS,
  type GridCols,
  type GridPreset,
  type GridRows,
} from "@/lib/canvas/grid-layout";
import { EASE_OUT, SPRING_SNAPPY, TRANSITION_UI } from "@/lib/motion/presets";
import { useBoothStore } from "@/stores/useBoothStore";

const DEFAULT_CATALOG_GRID: GridPreset = {
  id: "2x2",
  cols: 2,
  rows: 2,
  poseCount: 4,
  label: "2×2 Grid",
};

/**
 * Katalog interaktif ukuran grid (`1x1` - `2x3`) & 6 template bingkai
 * beserta filter kategori (`Semua`, `Sakura`, `Retro`, `Minimalis`).
 */
export function TemplatesCatalogClient() {
  const router = useRouter();
  const setStoreGrid = useBoothStore((state) => state.setGrid);
  const setStoreFrame = useBoothStore((state) => state.setFrameStyle);

  const [category, setCategory] = useState<"Semua" | FrameCategory>("Semua");
  const [selectedGrid, setSelectedGrid] = useState<GridPreset>(
    GRID_PRESETS.find((g) => g.id === "2x2") ?? DEFAULT_CATALOG_GRID,
  );
  const [selectedFrameId, setSelectedFrameId] = useState<FrameStyleId>(
    DEFAULT_FRAME_STYLE_ID,
  );

  const filteredFrames = useMemo(
    () => getFrameStylesByCategory(category),
    [category],
  );

  const activeFrame = getFrameStyleById(selectedFrameId);
  const gifConfig = getGifSamplingConfig(selectedGrid.poseCount);
  const gifSeconds = (gifConfig.highlightDurationMs / 1000).toFixed(1);

  function handleCategoryChange(nextCategory: "Semua" | FrameCategory) {
    setCategory(nextCategory);
    const nextList = getFrameStylesByCategory(nextCategory);
    const firstFrame = nextList[0];
    if (firstFrame && !nextList.some((f) => f.id === selectedFrameId)) {
      setSelectedFrameId(firstFrame.id);
    }
  }

  function handleStartPhotobox() {
    setStoreGrid(selectedGrid.cols as GridCols, selectedGrid.rows as GridRows);
    setStoreFrame(selectedFrameId);
    router.push(`/create?grid=${selectedGrid.id}&frame=${selectedFrameId}`);
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 sm:px-6 lg:gap-12 lg:py-10">
      {/* Header Intro + Filter Kategori */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: EASE_OUT }}
        className="flex flex-col items-start justify-between gap-6 border-b-2 border-border-strong pb-6 md:flex-row md:items-end"
      >
        <div className="max-w-2xl space-y-2">
          <span className="inline-block border-2 border-border-strong bg-secondary px-2.5 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
            KOLEKSI TERSEDIA • PHOTOBOOTH DUOSNAP
          </span>
          <h1 className="font-headline text-[24px] leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-[28px]">
            KATALOG STRIP &amp; TEMPLATE
          </h1>
          <p className="text-sm leading-relaxed font-medium text-on-surface-muted">
            Lihat seluruh pilihan ukuran strip (1×1 hingga 2×3) dan koleksi bingkai yang tersedia sebelum kamu masuk ke ruang photobox.
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <label
            htmlFor="catalog-category-filter"
            className="shrink-0 font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted"
          >
            KATEGORI:
          </label>
          <div className="relative flex-1 sm:w-52 sm:flex-initial">
            <select
              id="catalog-category-filter"
              value={category}
              onChange={(e) =>
                handleCategoryChange(e.target.value as "Semua" | FrameCategory)
              }
              className="min-h-[44px] w-full cursor-pointer appearance-none border-2 border-border-strong bg-surface-elevated py-2.5 pr-10 pl-4 font-headline text-xs font-bold tracking-[0.06em] text-on-surface shadow-pixel-sm"
            >
              {FRAME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === "Semua" ? "Semua Kategori" : cat}
                </option>
              ))}
            </select>
            <Image
              src="/icons/pixel/chevron-down.svg"
              alt=""
              width={18}
              height={18}
              className="pointer-events-none absolute top-1/2 right-3 h-[18px] w-[18px] -translate-y-1/2"
            />
          </div>
        </div>
      </motion.div>

      {/* Bagian 1: Pratinjau Interaktif + Daftar Ukuran Grid */}
      <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <PixelWindow
            title="PRATINJAU_KATALOG.EXE"
            liveLed
            showCursor
            rightSlot={
              <span className="border border-border-strong bg-secondary px-1.5 py-0.5 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
                {selectedGrid.cols}×{selectedGrid.rows}
              </span>
            }
            bodyClassName="flex min-h-[300px] items-center justify-center bg-surface-tinted px-6 py-8"
            footerSlot={
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span className="text-xs font-medium text-on-surface-muted">
                  Output: PNG Strip &amp; Dual-GIF {gifSeconds} dtk
                </span>
                <span className="font-headline text-xs font-bold tracking-[0.06em] text-tertiary">
                  GRATIS
                </span>
              </div>
            }
          >
            <StripPreview
              gridCols={selectedGrid.cols as GridCols}
              gridRows={selectedGrid.rows as GridRows}
              frameStyle={selectedFrameId}
              mode="photos"
              footerLeft={activeFrame.name.toUpperCase()}
              footerRight={`${selectedGrid.poseCount} POSE`}
              animateChange
            />
          </PixelWindow>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="space-y-1">
            <h2 className="font-headline text-[18px] leading-[1.25] text-on-surface sm:text-[20px]">
              1. UKURAN STRIP YANG TERSEDIA (1×1 — 2×3)
            </h2>
            <p className="text-sm font-medium text-on-surface-muted">
              Klik salah satu ukuran di bawah untuk melihat pratinjau tata letak dan jumlah posenya.
            </p>
          </div>

          <div
            role="group"
            aria-label="Daftar ukuran grid tersedia"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {GRID_PRESETS.map((preset) => {
              const isSelected = preset.id === selectedGrid.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedGrid(preset)}
                  className={`btn-arcade relative flex min-h-[68px] w-full items-center justify-between gap-3 bg-surface-elevated px-4 py-2.5 text-left ${
                    isSelected ? "shadow-pixel-sm" : ""
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="catalog-grid-active"
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 bg-secondary"
                    />
                  ) : null}
                  <div className="relative z-10 min-w-0 flex-1">
                    <p className="font-headline text-[20px] leading-[1.2] text-on-surface">
                      {preset.cols}×{preset.rows}
                    </p>
                    <p
                      className={`mt-0.5 text-xs leading-snug font-medium ${
                        isSelected ? "text-on-surface" : "text-on-surface-muted"
                      }`}
                    >
                      {GRID_DESCRIPTIONS[preset.id]}
                    </p>
                  </div>
                  <span className="relative z-10 shrink-0 border border-border-strong bg-surface-elevated px-2 py-0.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                    {preset.poseCount} POSE
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bagian 2: Koleksi Template Bingkai */}
      <section className="flex flex-col gap-6 border-t-2 border-dashed border-border-strong pt-8">
        <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 className="font-headline text-[18px] leading-[1.25] text-on-surface sm:text-[20px]">
              2. KOLEKSI TEMPLATE BINGKAI
            </h2>
            <p className="text-sm font-medium text-on-surface-muted">
              Dimuat dinamis dari koleksi aset template DuoSnap. Klik bingkai untuk mencobanya di pratinjau.
            </p>
          </div>
          <span className="shrink-0 font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
            {filteredFrames.length} TEMPLATE TERSEDIA
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <AnimatePresence mode="popLayout">
            {filteredFrames.map((frame) => {
              const isSelected = frame.id === selectedFrameId;
              return (
                <motion.button
                  layout
                  key={frame.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedFrameId(frame.id)}
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={TRANSITION_UI}
                  className={`btn-arcade pixel-card-lift flex flex-col items-stretch justify-between gap-2.5 p-2.5 text-left ${
                    isSelected
                      ? "bg-primary-container shadow-pixel-md"
                      : "bg-surface-elevated"
                  }`}
                >
                  <FrameMiniThumbnail
                    gridCols={selectedGrid.cols as GridCols}
                    gridRows={selectedGrid.rows as GridRows}
                    frameStyle={frame.id}
                    showWatermark
                    className="w-full"
                  />

                  <div className="flex flex-col gap-1">
                    <span className="font-headline text-[11px] leading-snug font-bold tracking-[0.04em] text-on-surface">
                      {frame.name}
                    </span>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-medium ${
                          isSelected ? "text-on-surface" : "text-on-surface-muted"
                        }`}
                      >
                        {frame.category}
                      </span>
                      {isSelected ? (
                        <span className="border border-border-strong bg-secondary px-1.5 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-on-secondary">
                          ✓ AKTIF
                        </span>
                      ) : null}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
      </section>

      {/* Banner CTA Bawah */}
      <PixelReveal variant="slide-right">
        <section className="flex flex-col items-start justify-between gap-4 border-2 border-border-strong bg-surface-elevated p-6 shadow-pixel-md sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2 className="font-headline text-[18px] leading-[1.25] text-on-surface sm:text-[20px]">
              SUDAH NEMU STRIP FAVORITMU?
            </h2>
            <p className="text-sm font-medium text-on-surface-muted">
              Masuk ke ruang photobox untuk memilih mode Solo atau Duo dan mulai sesi fotomu sekarang.
            </p>
          </div>

          <PixelButton
            variant="primary"
            onClick={handleStartPhotobox}
            className="w-full shrink-0 sm:w-auto"
          >
            Mulai Photobox →
          </PixelButton>
        </section>
      </PixelReveal>
    </div>
  );
}
