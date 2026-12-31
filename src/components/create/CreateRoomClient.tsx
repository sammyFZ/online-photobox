"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { FrameMiniThumbnail, StripPreview } from "@/components/studio/StripPreview";
import { BoothStepper } from "@/components/ui/BoothStepper";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelSelect, type PixelSelectOption } from "@/components/ui/PixelSelect";
import { PixelWindow } from "@/components/ui/PixelWindow";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import type { CreateRoomResponseData } from "@/lib/api/types";
import {
  filterFrameGridCombinations,
  paginateItems,
} from "@/lib/canvas/frame-catalog";
import {
  FRAME_CATEGORIES,
  getAllFrameGridCombinations,
  getFrameStyleById,
  isFrameStyleId,
  type FrameCategory,
} from "@/lib/canvas/frame-styles";
import {
  GRID_PRESETS,
  isValidGridDimensions,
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
import { getOrCreateGuestToken } from "@/stores/guest-token";
import { type BoothMode, useBoothStore } from "@/stores/useBoothStore";

const PAGE_SIZE = 6;

const CATEGORY_SWATCHES: Record<"Semua" | FrameCategory, string> = {
  Semua: "#FF9EC4",
  Sakura: "#FFD1E3",
  Retro: "#FFE066",
  Minimalis: "#B9F6D8",
};

function parseGridParam(raw: string | null): { cols: GridCols; rows: GridRows } | null {
  if (!raw) return null;
  const match = raw.match(/^(\d+)x(\d+)$/i);
  if (!match || !match[1] || !match[2]) return null;
  const cols = Number.parseInt(match[1], 10);
  const rows = Number.parseInt(match[2], 10);
  if (!isValidGridDimensions(cols, rows)) return null;
  return { cols, rows: rows as GridRows };
}

/**
 * Langkah 1: Pilih Mode (`Solo` / `Duo`) + Matriks 36 Kombinasi (`6 grid x 6 template`)
 * dengan dropdown `PixelSelect` 16-bit, tombol acak cepat, pratinjau 3D interaktif,
 * dan paginasi searah bergaya arcade stage select.
 */
export function CreateRoomClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const storeMode = useBoothStore((state) => state.mode);
  const storeCols = useBoothStore((state) => state.gridCols);
  const storeRows = useBoothStore((state) => state.gridRows);
  const storeFrame = useBoothStore((state) => state.frameStyle);
  const roomCode = useBoothStore((state) => state.roomCode);

  const setStoreMode = useBoothStore((state) => state.setMode);
  const setStoreGrid = useBoothStore((state) => state.setGrid);
  const setStoreFrame = useBoothStore((state) => state.setFrameStyle);
  const setStoreRoom = useBoothStore((state) => state.setRoom);
  const setStoreStep = useBoothStore((state) => state.setStep);

  const [gridFilter, setGridFilter] = useState<GridPreset["id"] | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<"Semua" | FrameCategory>(
    "Semua",
  );
  const [previewMode, setPreviewMode] = useState<"photos" | "placeholders">(
    "photos",
  );
  const [page, setPage] = useState(1);
  const [pageDirection, setPageDirection] = useState<1 | -1>(1);
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Sinkronkan query params (?mode=, ?grid=, ?frame=) ke store saat masuk ke `/create`
  useEffect(() => {
    setStoreStep(1);

    const modeParam = searchParams.get("mode");
    if (modeParam === "solo" || modeParam === "duo") {
      setStoreMode(modeParam);
    }

    const parsedGrid = parseGridParam(searchParams.get("grid"));
    if (parsedGrid) {
      setStoreGrid(parsedGrid.cols, parsedGrid.rows);
    }

    const frameParam = searchParams.get("frame");
    if (frameParam && isFrameStyleId(frameParam)) {
      setStoreFrame(frameParam);
    }
  }, [searchParams, setStoreFrame, setStoreGrid, setStoreMode, setStoreStep]);

  const gridSelectOptions = useMemo<
    PixelSelectOption<GridPreset["id"] | "all">[]
  >(
    () => [
      { value: "all", label: "Semua Ukuran", badge: "6 GRID" },
      ...GRID_PRESETS.map((preset) => ({
        value: preset.id,
        label: `${preset.cols}×${preset.rows} — ${preset.label}`,
        badge: `${preset.poseCount} POSE`,
      })),
    ],
    [],
  );

  const categorySelectOptions = useMemo<
    PixelSelectOption<"Semua" | FrameCategory>[]
  >(
    () =>
      FRAME_CATEGORIES.map((cat) => ({
        value: cat,
        label: cat === "Semua" ? "Semua Kategori" : cat,
        swatchHex: CATEGORY_SWATCHES[cat],
        badge: cat === "Semua" ? "6" : "2",
      })),
    [],
  );

  const filteredCombinations = useMemo(
    () =>
      filterFrameGridCombinations({
        gridId: gridFilter,
        category: categoryFilter,
      }),
    [gridFilter, categoryFilter],
  );

  const paginated = useMemo(
    () => paginateItems(filteredCombinations, page, PAGE_SIZE),
    [filteredCombinations, page],
  );

  const selectedFrameMeta = getFrameStyleById(storeFrame);
  const selectedKey = `${storeCols}x${storeRows}:${storeFrame}`;

  function handleSelectMode(nextMode: BoothMode) {
    setStoreMode(nextMode);
  }

  function handleGoToPage(nextPage: number) {
    if (nextPage === paginated.page) return;
    setPageDirection(nextPage > paginated.page ? 1 : -1);
    setPage(nextPage);
  }

  function handleRandomizeCombination() {
    const pool =
      filteredCombinations.length > 1
        ? filteredCombinations
        : getAllFrameGridCombinations();
    const candidates = pool.filter((item) => item.key !== selectedKey);
    const chosen =
      candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
    if (!chosen) return;

    setStoreGrid(chosen.grid.cols, chosen.grid.rows);
    setStoreFrame(chosen.frame.id);

    const idxInFiltered = filteredCombinations.findIndex(
      (item) => item.key === chosen.key,
    );
    if (idxInFiltered >= 0) {
      const targetPage = Math.floor(idxInFiltered / PAGE_SIZE) + 1;
      handleGoToPage(targetPage);
    }
  }

  async function handleCopyRoomCode() {
    if (!roomCode) {
      toast({
        variant: "info",
        title: "KODE ROOM BELUM DIBUAT",
        description:
          "Klik 'Masuk Ruang Foto Duo →' terlebih dahulu untuk membuat kode room aktif.",
      });
      return;
    }

    try {
      await navigator.clipboard.writeText(`#${roomCode}`);
      toast({
        variant: "success",
        title: "KODE ROOM DISALIN",
        description: `Kode #${roomCode} siap dibagikan ke temanmu.`,
      });
    } catch {
      toast({
        variant: "warning",
        title: "SALIN OTOMATIS GAGAL",
        description: `Salin kode secara manual: #${roomCode}`,
      });
    }
  }

  async function handleEnterStudio() {
    if (storeMode === "solo") {
      setStoreRoom(null, "host");
      setStoreStep(2);
      router.push(
        `/studio/solo?grid=${storeCols}x${storeRows}&frame=${storeFrame}`,
      );
      return;
    }

    setCreatingRoom(true);
    try {
      const guestToken = getOrCreateGuestToken();
      const created = await apiFetch<CreateRoomResponseData>("/api/rooms", {
        method: "POST",
        body: JSON.stringify({
          guestToken,
          gridCols: storeCols,
          gridRows: storeRows,
          frameStyle: storeFrame,
        }),
      });

      setStoreMode("duo");
      setStoreGrid(
        created.config.gridCols as GridCols,
        created.config.gridRows as GridRows,
      );
      setStoreFrame(created.config.frameStyle);
      setStoreRoom(created.code, "host");
      setStoreStep(2);

      toast({
        variant: "success",
        title: `ROOM #${created.code} DIBUAT`,
        description: "Masuk ke ruang foto Duo. Bagikan kode ke temanmu!",
      });

      router.push(`/room/${created.code}`);
    } catch (error) {
      if (error instanceof ApiClientError) {
        toast({
          variant: "error",
          title: "GAGAL MEMBUAT ROOM DUO",
          description:
            error.status === 404
              ? "Layanan pembuatan room sedang tidak tersedia. Coba lagi sebentar atau gunakan Mode Solo."
              : error.message,
        });
      } else {
        toast({
          variant: "error",
          title: "GALAT • KONEKSI GAGAL",
          description: "Tidak dapat membuat room Duo saat ini. Coba lagi.",
        });
      }
    } finally {
      setCreatingRoom(false);
    }
  }

  const pageSliceKey = `${paginated.page}-${gridFilter}-${categoryFilter}`;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4 sm:px-6 lg:py-5">
      {/* Page Heading + Animated Room Code / Solo Pill */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        className="flex flex-col items-start justify-between gap-3 border-b-2 border-dashed border-border-subtle pb-3 lg:flex-row lg:items-end"
      >
        <div className="max-w-2xl space-y-1">
          <span className="inline-block border-2 border-border-strong bg-secondary px-2.5 py-0.5 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
            SOLO &amp; DUO • PERSIAPAN SESI
          </span>
          <h1 className="font-headline text-[22px] leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-[26px]">
            BUAT ROOM &amp; PILIH FRAME
          </h1>
          <p className="text-sm leading-relaxed font-medium text-on-surface-muted">
            Pilih ukuran grid dan template frame untuk sesi fotomu—bisa dipakai sendiri (Solo) maupun berdua bareng teman (Duo).
          </p>
        </div>

        {/* Room Code Pill ↔ Solo Status Pill */}
        <div className="w-full sm:w-auto">
          <AnimatePresence mode="wait">
            {storeMode === "duo" ? (
              roomCode ? (
                <motion.div
                  key="mode-pill-duo-active"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15, ease: EASE_OUT }}
                  className="flex w-full flex-wrap items-center justify-between gap-2 border-2 border-border-strong bg-surface-elevated py-1 pr-1 pl-4 shadow-pixel-sm sm:w-auto"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
                      KODE ROOM:
                    </span>
                    <span className="font-mono text-xs font-semibold tracking-[0.06em] text-primary">
                      #{roomCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyRoomCode}
                    className="btn-arcade min-h-[44px] bg-secondary px-3.5 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary"
                  >
                    SALIN
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="mode-pill-duo-auto"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15, ease: EASE_OUT }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center border-2 border-border-strong bg-surface-elevated px-3.5 py-2 font-headline text-xs font-bold tracking-[0.05em] text-on-surface-muted shadow-pixel-sm sm:w-auto"
                >
                  KODE ROOM: OTOMATIS SAAT MASUK
                </motion.div>
              )
            ) : (
              <motion.div
                key="mode-pill-solo"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15, ease: EASE_OUT }}
                className="inline-flex min-h-[44px] w-full items-center justify-center border-2 border-border-strong bg-tertiary-container px-4 py-2 font-headline text-xs font-bold tracking-[0.06em] text-on-surface shadow-pixel-sm sm:w-auto"
              >
                MODE SOLO • TANPA KODE ROOM
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* 4-Step Booth Stepper */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.05, ease: EASE_OUT }}
      >
        <BoothStepper activeStep={1} />
      </motion.div>

      {/* 2-Column Split Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Kiri: Sliding Mode Switcher + Pratinjau Frame Interaktif + CTA */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.34, delay: 0.09, ease: EASE_OUT }}
          className="flex flex-col gap-3 lg:col-span-5"
        >
          {/* Sliding Arcade Toggle Mode Duo / Solo */}
          <div
            role="group"
            aria-label="Pilih mode sesi"
            className="grid grid-cols-2 border-2 border-border-strong bg-surface-elevated shadow-pixel-sm"
          >
            <button
              type="button"
              aria-pressed={storeMode === "duo"}
              onClick={() => handleSelectMode("duo")}
              className="relative min-h-[44px] cursor-pointer px-3 py-2 text-center font-headline text-xs font-bold tracking-[0.05em] text-on-surface"
            >
              {storeMode === "duo" ? (
                <motion.span
                  layoutId="create-mode-thumb"
                  transition={SPRING_SNAPPY}
                  aria-hidden="true"
                  className="absolute inset-0 bg-secondary"
                />
              ) : null}
              <span className="relative z-10">MODE: DUO (2 ORANG)</span>
            </button>
            <button
              type="button"
              aria-pressed={storeMode === "solo"}
              onClick={() => handleSelectMode("solo")}
              className="relative min-h-[44px] cursor-pointer border-l-2 border-border-strong px-3 py-2 text-center font-headline text-xs font-bold tracking-[0.05em] text-on-surface"
            >
              {storeMode === "solo" ? (
                <motion.span
                  layoutId="create-mode-thumb"
                  transition={SPRING_SNAPPY}
                  aria-hidden="true"
                  className="absolute inset-0 bg-secondary"
                />
              ) : null}
              <span className="relative z-10">MODE: SOLO (1 ORANG)</span>
            </button>
          </div>

          <PixelWindow
            title="PRATINJAU_FRAME.EXE"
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
                  {storeCols}×{storeRows}
                </span>
              </div>
            }
            bodyClassName="bg-pixel-checker flex min-h-[210px] items-center justify-center px-4 py-4"
            footerSlot={
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
                  TERPILIH:
                </span>
                <AnimatePresence mode="wait">
                  <motion.span
                    key={selectedKey}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14, ease: EASE_OUT }}
                    className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface"
                  >
                    {storeCols}×{storeRows} • {selectedFrameMeta.name}
                  </motion.span>
                </AnimatePresence>
              </div>
            }
          >
            <StripPreview
              gridCols={storeCols}
              gridRows={storeRows}
              frameStyle={storeFrame}
              mode={previewMode}
              footerLeft={selectedFrameMeta.name.toUpperCase()}
              footerRight={`${storeCols * storeRows} POSE`}
              animateChange
              interactiveTilt
            />
          </PixelWindow>

          <PixelButton
            variant="primary"
            fullWidth
            loading={creatingRoom}
            onClick={handleEnterStudio}
          >
            {creatingRoom
              ? "Membuat Room Duo..."
              : storeMode === "duo"
                ? "Masuk Ruang Foto Duo →"
                : "Mulai Sesi Foto Solo →"}
          </PixelButton>
        </motion.div>

        {/* Kanan: Picker 36 Kombinasi dengan PixelSelect & Stage Pagination */}
        <motion.section
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.34, delay: 0.12, ease: EASE_OUT }}
          aria-label="Daftar pilihan frame"
          className="border-2 border-border-strong bg-surface-elevated shadow-pixel-lg lg:col-span-7"
        >
          {/* Picker Header + Custom PixelSelect Filters + Acak Button */}
          <div className="space-y-3 border-b-2 border-border-strong bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[18px] leading-[1.25] text-on-surface sm:text-[20px]">
                  PILIH FRAME ROOM
                </h2>
                <p className="text-xs font-medium text-on-surface-muted">
                  Menampilkan {paginated.items.length} dari {paginated.totalItems} pilihan frame
                </p>
              </div>

              <button
                type="button"
                onClick={handleRandomizeCombination}
                className="btn-arcade inline-flex min-h-[44px] items-center gap-1.5 bg-primary-container px-3 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-primary-container shadow-pixel-sm"
              >
                <Image
                  src="/icons/pixel/spark-star.svg"
                  alt=""
                  width={14}
                  height={14}
                  className="h-3.5 w-3.5 shrink-0"
                />
                <span>ACAK FRAME</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <PixelSelect
                id="filter-grid-size"
                ariaLabel="Filter ukuran grid"
                value={gridFilter}
                options={gridSelectOptions}
                onChange={(nextGrid) => {
                  setGridFilter(nextGrid);
                  setPageDirection(1);
                  setPage(1);
                }}
              />

              <PixelSelect
                id="filter-frame-category"
                ariaLabel="Filter kategori bingkai"
                value={categoryFilter}
                options={categorySelectOptions}
                onChange={(nextCat) => {
                  setCategoryFilter(nextCat);
                  setPageDirection(1);
                  setPage(1);
                }}
              />
            </div>
          </div>

          {/* Grid 6 Kartu per Halaman dengan Directional Slide & Sliding Active Highlight */}
          <div className="overflow-hidden bg-surface-tinted p-4">
            <AnimatePresence mode="wait" custom={pageDirection}>
              <motion.div
                key={pageSliceKey}
                custom={pageDirection}
                initial={{ opacity: 0, x: pageDirection * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: pageDirection * -16 }}
                transition={TRANSITION_UI}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                {paginated.items.map((combo) => {
                  const isSelected = combo.key === selectedKey;
                  return (
                    <button
                      key={combo.key}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setStoreGrid(combo.grid.cols, combo.grid.rows);
                        setStoreFrame(combo.frame.id);
                      }}
                      className={`btn-arcade pixel-card-lift relative flex min-h-[78px] w-full items-center gap-3 bg-surface-elevated p-2.5 text-left ${
                        isSelected ? "shadow-pixel-md" : ""
                      }`}
                    >
                      {isSelected ? (
                        <motion.span
                          layoutId={`create-card-active-${pageSliceKey}`}
                          transition={SPRING_SNAPPY}
                          aria-hidden="true"
                          className="absolute inset-0 bg-secondary"
                        />
                      ) : null}

                      <FrameMiniThumbnail
                        gridCols={combo.grid.cols}
                        gridRows={combo.grid.rows}
                        frameStyle={combo.frame.id}
                        className="relative z-10 w-15 shrink-0"
                      />

                      <div className="relative z-10 min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="font-headline text-[11px] leading-snug font-bold tracking-[0.04em] text-on-surface">
                            {combo.frame.name}
                          </span>
                          <span className="shrink-0 border border-border-strong bg-surface-elevated px-1.5 py-0.5 font-headline text-[11px] font-bold tracking-[0.05em] text-on-surface">
                            {combo.grid.cols}×{combo.grid.rows}
                          </span>
                        </div>

                        <p
                          className={`text-xs font-medium ${
                            isSelected ? "text-on-surface" : "text-on-surface-muted"
                          }`}
                        >
                          {combo.grid.poseCount} Pose • {combo.frame.category}
                        </p>

                        {isSelected ? (
                          <motion.p
                            initial={{ opacity: 0, x: -4 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={SPRING_PLAYFUL}
                            className="pt-0.5 font-headline text-[11px] font-bold tracking-[0.06em] text-on-surface"
                          >
                            ✓ DIPILIH
                          </motion.p>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Arcade Stage Pagination Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-border-strong bg-surface-elevated px-4 py-2.5">
            <div
              role="navigation"
              aria-label="Halaman pilihan frame"
              className="flex flex-wrap items-center gap-1"
            >
              {Array.from({ length: paginated.totalPages }, (_, idx) => {
                const num = idx + 1;
                const isCurrent = num === paginated.page;
                return (
                  <button
                    key={num}
                    type="button"
                    aria-current={isCurrent ? "page" : undefined}
                    aria-label={`Halaman ${num}`}
                    onClick={() => handleGoToPage(num)}
                    className="relative inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center border-2 border-border-strong bg-surface font-mono text-xs font-semibold text-on-surface"
                  >
                    {isCurrent ? (
                      <motion.span
                        layoutId="create-page-dot"
                        transition={SPRING_SNAPPY}
                        aria-hidden="true"
                        className="absolute inset-0 bg-secondary"
                      />
                    ) : null}
                    <span className="relative z-10">{num}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!paginated.hasPrev}
                onClick={() => handleGoToPage(Math.max(1, paginated.page - 1))}
                className="btn-arcade min-h-[44px] bg-surface-elevated px-3 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface disabled:opacity-40"
              >
                ← Prev
              </button>
              <button
                type="button"
                disabled={!paginated.hasNext}
                onClick={() =>
                  handleGoToPage(
                    Math.min(paginated.totalPages, paginated.page + 1),
                  )
                }
                className="btn-arcade min-h-[44px] bg-surface-elevated px-3 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
