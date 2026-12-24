"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { FrameMiniThumbnail, StripPreview } from "@/components/studio/StripPreview";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelReveal } from "@/components/ui/PixelReveal";
import { PixelSelect, type PixelSelectOption } from "@/components/ui/PixelSelect";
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
import {
  EASE_OUT,
  SPRING_PLAYFUL,
  SPRING_SNAPPY,
  TRANSITION_UI,
} from "@/lib/motion/presets";
import { useBoothStore } from "@/stores/useBoothStore";

const DEFAULT_CATALOG_GRID: GridPreset = {
  id: "2x2",
  cols: 2,
  rows: 2,
  poseCount: 4,
  label: "2×2 Grid",
};

const CATEGORY_SWATCHES: Record<"Semua" | FrameCategory, string> = {
  Semua: "#FF9EC4",
  Sakura: "#FFD1E3",
  Retro: "#FFE066",
  Minimalis: "#B9F6D8",
};

/**
 * Katalog interaktif ukuran grid (`1x1` - `2x3`) & 6 template bingkai
 * dengan `PixelSelect` 16-bit, pratinjau 3D interaktif, tombol acak cepat,
 * dan transisi koleksi yang responsif.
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
  const [previewMode, setPreviewMode] = useState<"photos" | "placeholders">(
    "photos",
  );

  const categoryOptions = useMemo<
    PixelSelectOption<"Semua" | FrameCategory>[]
  >(
    () =>
      FRAME_CATEGORIES.map((cat) => ({
        value: cat,
        label: cat === "Semua" ? "Semua Kategori" : cat,
        swatchHex: CATEGORY_SWATCHES[cat],
        badge: `${getFrameStylesByCategory(cat).length}`,
      })),
    [],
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

  function handleRandomize() {
    const nextGrid =
      GRID_PRESETS[Math.floor(Math.random() * GRID_PRESETS.length)] ??
      DEFAULT_CATALOG_GRID;
    const pool = filteredFrames.length > 0 ? filteredFrames : getFrameStylesByCategory("Semua");
    const nextFrame = pool[Math.floor(Math.random() * pool.length)] ?? activeFrame;
    setSelectedGrid(nextGrid);
    setSelectedFrameId(nextFrame.id);
  }

  function handleStartPhotobox() {
    setStoreGrid(selectedGrid.cols as GridCols, selectedGrid.rows as GridRows);
    setStoreFrame(selectedFrameId);
    router.push(`/create?grid=${selectedGrid.id}&frame=${selectedFrameId}`);
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 sm:px-6 lg:gap-12 lg:py-10">
      {/* Header Intro + PixelSelect Filter Kategori */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: EASE_OUT }}
        className="flex flex-col items-start justify-between gap-6 border-b-2 border-dashed border-border-subtle pb-6 md:flex-row md:items-end"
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

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <span className="shrink-0 font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
            KATEGORI:
          </span>
          <PixelSelect
            id="catalog-category-filter"
            ariaLabel="Filter kategori bingkai"
            value={category}
            options={categoryOptions}
            onChange={handleCategoryChange}
            className="min-w-[200px] flex-1 sm:w-56 sm:flex-initial"
          />
        </div>
      </motion.div>

      {/* Bagian 1: Pratinjau Interaktif 3D + Daftar Ukuran Grid */}
      <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
        <motion.div
          initial={{ opacity: 0, x: -18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.36, delay: 0.06, ease: EASE_OUT }}
          className="lg:col-span-5"
        >
          <PixelWindow
            title="PRATINJAU_KATALOG.EXE"
            liveLed
            showCursor
            rightSlot={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewMode((prev) =>
                      prev === "photos" ? "placeholders" : "photos",
                    )
                  }
                  className="cursor-pointer border border-border-strong bg-surface-elevated px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.05em] text-on-surface hover:bg-surface-tinted"
                >
                  {previewMode === "photos" ? "GRID" : "FOTO"}
                </button>
                <span className="border border-border-strong bg-secondary px-1.5 py-0.5 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
                  {selectedGrid.cols}×{selectedGrid.rows}
                </span>
              </div>
            }
            bodyClassName="bg-pixel-checker flex min-h-[300px] items-center justify-center px-6 py-8"
            footerSlot={
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={`${selectedGrid.id}-${gifSeconds}`}
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.14, ease: EASE_OUT }}
                    className="text-xs font-medium text-on-surface-muted"
                  >
                    Output: PNG Strip &amp; Dual-GIF{" "}
                    <strong className="font-mono font-semibold text-primary">
                      {gifSeconds} dtk
                    </strong>
                  </motion.span>
                </AnimatePresence>
                <button
                  type="button"
                  onClick={handleRandomize}
                  className="inline-flex cursor-pointer items-center gap-1 border border-border-strong bg-primary-container px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-on-primary-container hover:bg-secondary"
                >
                  <Image
                    src="/icons/pixel/spark-star.svg"
                    alt=""
                    width={12}
                    height={12}
                    className="h-3 w-3 shrink-0"
                  />
                  ACAK
                </button>
              </div>
            }
          >
            <StripPreview
              gridCols={selectedGrid.cols as GridCols}
              gridRows={selectedGrid.rows as GridRows}
              frameStyle={selectedFrameId}
              mode={previewMode}
              footerLeft={activeFrame.name.toUpperCase()}
              footerRight={`${selectedGrid.poseCount} POSE`}
              animateChange
              interactiveTilt
            />
          </PixelWindow>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.36, delay: 0.1, ease: EASE_OUT }}
          className="flex flex-col gap-4 lg:col-span-7"
        >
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
                  className={`btn-arcade pixel-card-lift relative flex min-h-[68px] w-full items-center justify-between gap-3 bg-surface-elevated px-4 py-2.5 text-left ${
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
        </motion.div>
      </section>

      {/* Bagian 2: Koleksi Template Bingkai */}
      <PixelReveal
        variant="pop"
        className="flex flex-col gap-6 border-t-2 border-dashed border-border-subtle pt-8"
      >
        <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 className="font-headline text-[18px] leading-[1.25] text-on-surface sm:text-[20px]">
              2. KOLEKSI TEMPLATE BINGKAI
            </h2>
            <p className="text-sm font-medium text-on-surface-muted">
              Dimuat dinamis dari koleksi aset template DuoSnap. Klik bingkai untuk langsung mencobanya di pratinjau.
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
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={TRANSITION_UI}
                  className={`btn-arcade pixel-card-lift group relative flex flex-col items-stretch justify-between gap-2.5 bg-surface-elevated p-2.5 text-left ${
                    isSelected ? "shadow-pixel-md" : ""
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="catalog-frame-selected"
                      transition={SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 bg-primary-container"
                    />
                  ) : null}

                  <FrameMiniThumbnail
                    gridCols={selectedGrid.cols as GridCols}
                    gridRows={selectedGrid.rows as GridRows}
                    frameStyle={frame.id}
                    showWatermark
                    className="relative z-10 w-full"
                  />

                  <div className="relative z-10 flex flex-col gap-1">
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
                        <motion.span
                          initial={{ scale: 0.9, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={SPRING_PLAYFUL}
                          className="border border-border-strong bg-secondary px-1.5 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-on-secondary"
                        >
                          ✓ AKTIF
                        </motion.span>
                      ) : (
                        <span className="font-headline text-[10px] font-bold text-primary opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                          COBA →
                        </span>
                      )}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
      </PixelReveal>

      {/* Banner CTA Bawah */}
      <PixelReveal variant="slide-right">
        <section className="flex flex-col items-start justify-between gap-4 border-2 border-border-strong bg-surface-elevated p-6 shadow-pixel-md sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2 className="font-headline text-[18px] leading-[1.25] text-on-surface sm:text-[20px]">
              SUDAH NEMU STRIP FAVORITMU?
            </h2>
            <p className="text-sm font-medium text-on-surface-muted">
              Masuk ke ruang photobox dengan{" "}
              <strong className="font-bold text-on-surface">
                {selectedGrid.cols}×{selectedGrid.rows} {activeFrame.name}
              </strong>{" "}
              untuk memilih mode Solo atau Duo sekarang.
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
