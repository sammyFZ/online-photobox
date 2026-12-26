"use client";

import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { PixelButton } from "@/components/ui/PixelButton";
import {
  PixelSelect,
  type PixelSelectOption,
} from "@/components/ui/PixelSelect";
import { PixelWindow } from "@/components/ui/PixelWindow";
import {
  BACKGROUND_PRESETS,
  isValidHexColor,
  type BackgroundCategory,
  type BackgroundPresetId,
} from "@/lib/canvas/backgrounds";
import {
  BOOTH_FILTERS,
  renderStripToCanvas,
} from "@/lib/canvas/compositor";
import type { CapturedPoseMemory } from "@/lib/canvas/cutout-store";
import { getFrameStyleById, type FrameStyleId } from "@/lib/canvas/frame-styles";
import { getGifSamplingConfig } from "@/lib/canvas/gif-duration";
import type { GridCols, GridRows } from "@/lib/canvas/grid-layout";
import { EASE_OUT, SPRING_SNAPPY } from "@/lib/motion/presets";
import type { BoothFilter } from "@/stores/useBoothStore";

type BgCategoryOption = BackgroundCategory | "custom";

const BG_CATEGORY_OPTIONS: readonly PixelSelectOption<BgCategoryOption>[] = [
  {
    value: "motif",
    label: "Motif Arcade",
    badge: "5 MOTIF",
    swatchHex: "#FFD1E3",
  },
  {
    value: "solid",
    label: "Warna Polos",
    badge: "5 WARNA",
    swatchHex: "#FFE066",
  },
  {
    value: "custom",
    label: "Warna Kustom (#HEX)",
    badge: "BEBAS",
    swatchHex: "#D41E6C",
  },
] as const;

const QUICK_CUSTOM_HEX = [
  "#FFE4EE",
  "#D41E6C",
  "#FFE066",
  "#B9F6D8",
  "#2A121F",
  "#8EC5FF",
] as const;

function getPresetSwatchCss(id: BackgroundPresetId): CSSProperties {
  switch (id) {
    case "sakura-dots":
      return {
        backgroundColor: "#FFF5F8",
        backgroundImage: "radial-gradient(#F2B6CE 1.5px, transparent 1.5px)",
        backgroundSize: "10px 10px",
      };
    case "checker-pink":
      return {
        backgroundColor: "#FFE4EE",
        backgroundImage: [
          "linear-gradient(45deg, #FFD1E3 25%, transparent 25%)",
          "linear-gradient(-45deg, #FFD1E3 25%, transparent 25%)",
          "linear-gradient(45deg, transparent 75%, #FFD1E3 75%)",
          "linear-gradient(-45deg, transparent 75%, #FFD1E3 75%)",
        ].join(", "),
        backgroundSize: "14px 14px",
        backgroundPosition: "0 0, 0 7px, 7px -7px, -7px 0",
      };
    case "arcade-grid":
      return {
        backgroundColor: "#FFF5F8",
        backgroundImage:
          "linear-gradient(to right, #F2B6CE 1px, transparent 1px), linear-gradient(to bottom, #F2B6CE 1px, transparent 1px)",
        backgroundSize: "10px 10px",
      };
    case "starry-night":
      return {
        backgroundColor: "#2A121F",
        backgroundImage:
          "radial-gradient(#FFE066 1.5px, transparent 1.5px), radial-gradient(#FF9EC4 1.5px, transparent 1.5px)",
        backgroundSize: "14px 14px",
        backgroundPosition: "0 0, 7px 7px",
      };
    case "sunset-sky":
      return {
        backgroundImage:
          "linear-gradient(to bottom, #FFD1E3 0% 33%, #FF9EC4 33% 66%, #FFE066 66% 100%)",
      };
    case "butter-yellow":
      return { backgroundColor: "#FFE066" };
    case "fresh-mint":
      return { backgroundColor: "#B9F6D8" };
    case "sakura-pink":
      return { backgroundColor: "#FF9EC4" };
    case "soft-sakura":
      return { backgroundColor: "#FFE4EE" };
    case "studio-white":
      return { backgroundColor: "#FFFFFF" };
  }
}

export interface BackgroundPickerProps {
  gridCols: GridCols;
  gridRows: GridRows;
  frameStyle: FrameStyleId;
  bgType: BgCategoryOption;
  bgValue: string;
  filter: BoothFilter;
  poses: readonly (CapturedPoseMemory | undefined)[];
  hasTransparency: boolean;
  isProcessing: boolean;
  onSelectBackground: (type: BgCategoryOption, value: string) => void;
  onSelectFilter: (filter: BoothFilter) => void;
  onRetryBgRemoval?: () => void;
  onBackToRetake: () => void;
  onSaveAndProcess: () => void;
}

/**
 * Langkah 3 — Pilih Background Gabungan & Filter Warna (sinkron Figma `13:1151`).
 * Menggunakan `PixelSelect` 16-bit untuk kategori, live `<canvas>` preview instan,
 * sliding `layoutId` filter pills, dan tombol aksi simpan ke pipeline Dual-GIF.
 */
export function BackgroundPicker({
  gridCols,
  gridRows,
  frameStyle,
  bgType,
  bgValue,
  filter,
  poses,
  hasTransparency,
  isProcessing,
  onSelectBackground,
  onSelectFilter,
  onRetryBgRemoval,
  onBackToRetake,
  onSaveAndProcess,
}: BackgroundPickerProps) {
  const prefersReducedMotion = useReducedMotion();
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [hexInput, setHexInput] = useState(
    isValidHexColor(bgValue) ? bgValue.toUpperCase() : "#FF9EC4",
  );
  const [flashTick, setFlashTick] = useState(0);
  const [shuffleCount, setShuffleCount] = useState(0);

  const frameMeta = getFrameStyleById(frameStyle);
  const poseCount = gridCols * gridRows;
  const gifConfig = useMemo(() => getGifSamplingConfig(poseCount), [poseCount]);

  const motifPresets = useMemo(
    () => BACKGROUND_PRESETS.filter((preset) => preset.category === "motif"),
    [],
  );
  const solidPresets = useMemo(
    () => BACKGROUND_PRESETS.filter((preset) => preset.category === "solid"),
    [],
  );

  // Render ulang pratinjau kanvas secara terjadwal (RAF) agar tidak menumpuk di main thread
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (cancelled) return;
      void renderStripToCanvas(canvas, {
        gridCols,
        gridRows,
        frameStyle,
        backgroundId: bgValue,
        filter,
        poses,
        outputScale: 0.45,
      }).catch((err) => {
        if (!cancelled) {
          console.warn("[DuoSnap] Gagal memperbarui pratinjau strip:", err);
        }
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [bgValue, filter, frameStyle, gridCols, gridRows, poses]);

  function handleCategoryChange(nextCategory: BgCategoryOption) {
    if (nextCategory === "motif") {
      const currentIsMotif = motifPresets.some((p) => p.id === bgValue);
      onSelectBackground(
        "motif",
        currentIsMotif ? bgValue : (motifPresets[0]?.id ?? "sakura-dots"),
      );
      setFlashTick((t) => t + 1);
      return;
    }

    if (nextCategory === "solid") {
      const currentIsSolid = solidPresets.some((p) => p.id === bgValue);
      onSelectBackground(
        "solid",
        currentIsSolid ? bgValue : (solidPresets[0]?.id ?? "butter-yellow"),
      );
      setFlashTick((t) => t + 1);
      return;
    }

    const safeHex = isValidHexColor(hexInput) ? hexInput.toUpperCase() : "#FF9EC4";
    setHexInput(safeHex);
    onSelectBackground("custom", safeHex);
    setFlashTick((t) => t + 1);
  }

  function handlePresetClick(category: BackgroundCategory, id: BackgroundPresetId) {
    onSelectBackground(category, id);
    setFlashTick((t) => t + 1);
  }

  function handleHexTextChange(raw: string) {
    const normalized = raw.startsWith("#") ? raw.toUpperCase() : `#${raw.toUpperCase()}`;
    setHexInput(normalized.slice(0, 7));
    if (isValidHexColor(normalized)) {
      onSelectBackground("custom", normalized);
      setFlashTick((t) => t + 1);
    }
  }

  function handleColorPickerChange(hex: string) {
    const upper = hex.toUpperCase();
    setHexInput(upper);
    if (isValidHexColor(upper)) {
      onSelectBackground("custom", upper);
      setFlashTick((t) => t + 1);
    }
  }

  function handleRandomBackground() {
    const candidates = BACKGROUND_PRESETS.filter((p) => p.id !== bgValue);
    const chosen =
      candidates[Math.floor(Math.random() * candidates.length)] ??
      BACKGROUND_PRESETS[0];
    if (!chosen) return;
    onSelectBackground(chosen.category, chosen.id);
    setShuffleCount((c) => c + 1);
    setFlashTick((t) => t + 1);
  }

  const activePresetMeta = BACKGROUND_PRESETS.find((p) => p.id === bgValue);
  const activeBgLabel = activePresetMeta
    ? activePresetMeta.name
    : isValidHexColor(bgValue)
      ? `Kustom ${bgValue.toUpperCase()}`
      : bgValue;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Kolom Kiri: Stage Pratinjau Strip Gabungan (murni viewport, sticky di desktop) */}
      <div className="lg:sticky lg:top-6 lg:col-span-5">
        <PixelWindow
          title="PRATINJAU_HASIL.EXE"
          rightSlot={
            <span className="border-2 border-border-strong bg-surface-elevated px-2 py-0.5 font-mono text-[11px] font-bold text-on-surface">
              {gridCols}×{gridRows}
            </span>
          }
          bodyClassName="bg-surface p-4 sm:p-5"
          footerSlot={
            <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-tinted px-4 py-2.5 font-mono text-[11px] text-on-surface-muted">
              <span>
                Latar: <strong className="text-on-surface">{activeBgLabel}</strong>
              </span>
              <span>
                {frameMeta.name} • {gridCols}×{gridRows}
              </span>
            </div>
          }
        >
          <div className="flex flex-col items-center">
            <motion.div
              animate={
                !prefersReducedMotion && flashTick > 0
                  ? { scale: [0.985, 1] }
                  : undefined
              }
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="relative mx-auto w-full max-w-[300px] border-2 border-border-strong bg-surface-elevated p-2 shadow-pixel-md"
            >
              <canvas
                ref={previewCanvasRef}
                aria-label="Pratinjau photo strip dengan latar dan filter pilihan"
                className="block h-auto w-full"
              />
              {!prefersReducedMotion && flashTick > 0 ? (
                <motion.span
                  key={flashTick}
                  aria-hidden="true"
                  initial={{ opacity: 0.42 }}
                  animate={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="pointer-events-none absolute inset-0 bg-surface-elevated"
                />
              ) : null}
            </motion.div>

            {!hasTransparency ? (
              <div className="mt-4 w-full space-y-2.5 border-2 border-border-strong bg-secondary/35 p-3 text-xs leading-relaxed text-on-surface">
                <div className="flex items-start gap-2">
                  <Image
                    src="/icons/pixel/alert.svg"
                    alt=""
                    width={16}
                    height={16}
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  <p>
                    Foto sedang memakai <strong>latar asli ruangan</strong>.
                    Filter warna tetap aktif penuh, atau jalankan AI Hapus Latar
                    sekarang untuk mengganti background.
                  </p>
                </div>
                {onRetryBgRemoval ? (
                  <PixelButton
                    variant="secondary"
                    size="sm"
                    fullWidth
                    disabled={isProcessing}
                    onClick={onRetryBgRemoval}
                  >
                    <Image
                      src="/icons/pixel/spark.svg"
                      alt=""
                      width={14}
                      height={14}
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span>Hapus Latar AI Sekarang</span>
                  </PixelButton>
                ) : null}
              </div>
            ) : null}
          </div>
        </PixelWindow>
      </div>

      {/* Kolom Kanan: Panel Pengaturan Background & Filter (seluruh kontrol berkumpul di sini) */}
      <div className="lg:col-span-7">
        <PixelWindow
          title="ATUR_LATAR.EXE"
          rightSlot={
            <span className="border-2 border-border-strong bg-tertiary-container px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-on-surface">
              3 / 4
            </span>
          }
          bodyClassName="bg-surface-elevated p-5 sm:p-6"
        >
          <div className="space-y-5">
            {/* Heading */}
            <div>
              <span className="inline-block border-2 border-border-strong bg-secondary px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.08em] text-on-secondary">
                LATAR & FILTER GABUNGAN
              </span>
              <h2 className="mt-2 font-headline text-lg leading-tight font-bold text-on-surface sm:text-xl">
                ATUR BACKGROUND GABUNGAN
              </h2>
              <p className="mt-1 text-sm text-on-surface-muted">
                Pilih latar belakang yang menyatu untuk seluruh pose strip PNG
                dan sentuh dengan filter warna favorit.
              </p>
            </div>

            {/* 1. Dropdown Kategori Latar + Tombol Acak Latar (Spatial Proximity) */}
            <div className="space-y-2">
              <label
                htmlFor="bg-category-select"
                className="block font-headline text-xs font-bold tracking-[0.06em] text-on-surface"
              >
                1. KATEGORI LATAR BELAKANG
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <div className="min-w-0 flex-1">
                  <PixelSelect
                    id="bg-category-select"
                    ariaLabel="Pilih kategori latar belakang"
                    value={bgType}
                    options={BG_CATEGORY_OPTIONS}
                    onChange={handleCategoryChange}
                  />
                </div>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleRandomBackground}
                  className="btn-arcade inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 bg-secondary px-4 py-2 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary shadow-pixel-sm"
                >
                  <motion.span
                    aria-hidden="true"
                    animate={
                      prefersReducedMotion
                        ? undefined
                        : { rotate: shuffleCount * 180 }
                    }
                    transition={SPRING_SNAPPY}
                    className="inline-flex h-4 w-4 items-center justify-center"
                  >
                    <Image
                      src="/icons/pixel/spark.svg"
                      alt=""
                      width={16}
                      height={16}
                      className="h-4 w-4"
                    />
                  </motion.span>
                  <span>ACAK LATAR</span>
                </button>
              </div>
            </div>

            {/* 2. Swatch Picker sesuai kategori */}
            <div className="min-h-[120px]">
              <AnimatePresence mode="wait">
                {bgType === "motif" ? (
                  <motion.div
                    key="motif-grid"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
                  >
                    {motifPresets.map((preset) => {
                      const isActive = bgValue === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handlePresetClick("motif", preset.id)}
                          aria-pressed={isActive}
                          className={`btn-arcade relative flex min-h-[84px] flex-col items-start justify-between gap-2 overflow-hidden p-2.5 text-left ${
                            isActive
                              ? "text-on-secondary shadow-pixel-sm"
                              : "bg-surface text-on-surface shadow-pixel-pink hover:bg-surface-tinted"
                          }`}
                        >
                          {isActive ? (
                            <motion.span
                              layoutId="bg-swatch-motif"
                              transition={SPRING_SNAPPY}
                              aria-hidden="true"
                              className="absolute inset-0 bg-secondary"
                            />
                          ) : null}
                          <div className="relative z-10 flex w-full items-center justify-between gap-2">
                            <span
                              style={getPresetSwatchCss(preset.id)}
                              aria-hidden="true"
                              className="h-8 w-12 shrink-0 border-2 border-border-strong"
                            />
                            {isActive ? (
                              <span className="border border-border-strong bg-surface-elevated px-1.5 py-0.5 font-headline text-[10px] font-bold text-primary">
                                ✓ AKTIF
                              </span>
                            ) : null}
                          </div>
                          <div className="relative z-10 flex flex-col items-start gap-0.5">
                            <span className="font-headline text-[11px] leading-tight font-bold tracking-[0.04em]">
                              {preset.name}
                            </span>
                            <span className="font-mono text-[10px] opacity-70">
                              Motif Arcade
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </motion.div>
                ) : bgType === "solid" ? (
                  <motion.div
                    key="solid-grid"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
                  >
                    {solidPresets.map((preset) => {
                      const isActive = bgValue === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handlePresetClick("solid", preset.id)}
                          aria-pressed={isActive}
                          className={`btn-arcade relative flex min-h-[84px] flex-col items-start justify-between gap-2 overflow-hidden p-2.5 text-left ${
                            isActive
                              ? "text-on-secondary shadow-pixel-sm"
                              : "bg-surface text-on-surface shadow-pixel-pink hover:bg-surface-tinted"
                          }`}
                        >
                          {isActive ? (
                            <motion.span
                              layoutId="bg-swatch-solid"
                              transition={SPRING_SNAPPY}
                              aria-hidden="true"
                              className="absolute inset-0 bg-secondary"
                            />
                          ) : null}
                          <div className="relative z-10 flex w-full items-center justify-between gap-2">
                            <span
                              style={getPresetSwatchCss(preset.id)}
                              aria-hidden="true"
                              className="h-8 w-12 shrink-0 border-2 border-border-strong"
                            />
                            {isActive ? (
                              <span className="border border-border-strong bg-surface-elevated px-1.5 py-0.5 font-headline text-[10px] font-bold text-primary">
                                ✓ AKTIF
                              </span>
                            ) : null}
                          </div>
                          <div className="relative z-10 flex flex-col items-start gap-0.5">
                            <span className="font-headline text-[11px] leading-tight font-bold tracking-[0.04em]">
                              {preset.name}
                            </span>
                            <span className="font-mono text-[10px] opacity-75">
                              {preset.previewHex}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </motion.div>
                ) : (
                  <motion.div
                    key="custom-hex"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="space-y-3 border-2 border-border-strong bg-surface p-4"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="relative flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center border-2 border-border-strong shadow-pixel-sm">
                        <span
                          aria-hidden="true"
                          style={{
                            backgroundColor: isValidHexColor(hexInput)
                              ? hexInput
                              : "#FF9EC4",
                          }}
                          className="h-full w-full"
                        />
                        <input
                          type="color"
                          aria-label="Pilih warna kustom"
                          value={
                            isValidHexColor(hexInput) ? hexInput : "#FF9EC4"
                          }
                          onChange={(event) =>
                            handleColorPickerChange(event.target.value)
                          }
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                      </label>

                      <div className="min-w-[160px] flex-1">
                        <label
                          htmlFor="custom-hex-input"
                          className="sr-only"
                        >
                          Kode warna HEX
                        </label>
                        <input
                          id="custom-hex-input"
                          type="text"
                          value={hexInput}
                          onChange={(event) =>
                            handleHexTextChange(event.target.value)
                          }
                          placeholder="#FF9EC4"
                          maxLength={7}
                          className="min-h-[44px] w-full border-2 border-border-strong bg-surface-elevated px-3 font-mono text-sm font-bold text-on-surface uppercase focus:outline-2 focus:outline-primary"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-on-surface-muted">
                        Cepat:
                      </span>
                      {QUICK_CUSTOM_HEX.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => handleColorPickerChange(hex)}
                          aria-label={`Pilih warna ${hex}`}
                          style={{ backgroundColor: hex }}
                          className="h-8 w-8 cursor-pointer border-2 border-border-strong shadow-pixel-sm transition-transform hover:-translate-y-0.5 active:scale-95"
                        />
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 3. Filter Warna (4 Pill dengan sliding layoutId) */}
            <div className="space-y-2 border-t-2 border-dashed border-border-subtle pt-4">
              <p className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                2. FILTER WARNA
              </p>
              <div
                role="radiogroup"
                aria-label="Pilih filter warna strip"
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {BOOTH_FILTERS.map((item) => {
                  const isActive = filter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => {
                        onSelectFilter(item.id);
                        setFlashTick((t) => t + 1);
                      }}
                      className={`relative min-h-[44px] cursor-pointer border-2 border-border-strong px-2.5 py-2 font-headline text-[11px] font-bold tracking-[0.05em] transition-colors ${
                        isActive
                          ? "text-on-secondary shadow-pixel-sm"
                          : "bg-surface text-on-surface hover:bg-surface-tinted"
                      }`}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="bg-filter-active"
                          transition={SPRING_SNAPPY}
                          aria-hidden="true"
                          className="absolute inset-0 bg-secondary"
                        />
                      ) : null}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Info Dual-GIF otomatis */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-border-strong bg-surface px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 font-headline text-[11px] font-bold tracking-[0.05em] text-on-surface">
                <Image
                  src="/icons/pixel/gif-play.svg"
                  alt=""
                  width={16}
                  height={16}
                  className="h-4 w-4 shrink-0"
                />
                OUTPUT DUAL-GIF OTOMATIS
              </span>
              <span className="font-mono text-[11px] text-on-surface-muted">
                Highlight {(gifConfig.highlightDurationMs / 1000).toFixed(1)}s •
                Live-Strip {(gifConfig.liveStripDurationMs / 1000).toFixed(1)}s
                (≤ 5.0s)
              </span>
            </div>

            {/* 4. Tombol Aksi Bawah */}
            <div className="flex flex-col-reverse gap-3 border-t-2 border-dashed border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-between">
              <PixelButton
                variant="secondary"
                disabled={isProcessing}
                onClick={onBackToRetake}
              >
                ← Ulangi Foto
              </PixelButton>

              <PixelButton
                variant="primary"
                loading={isProcessing}
                onClick={onSaveAndProcess}
              >
                <Image
                  src="/icons/pixel/spark-star.svg"
                  alt=""
                  width={16}
                  height={16}
                  className="h-4 w-4 shrink-0"
                />
                <span>Simpan & Proses Hasil →</span>
              </PixelButton>
            </div>
          </div>
        </PixelWindow>
      </div>
    </div>
  );
}
