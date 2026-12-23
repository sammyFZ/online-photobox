"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { FrameMiniThumbnail, StripPreview } from "@/components/studio/StripPreview";
import { BoothStepper } from "@/components/ui/BoothStepper";
import { PixelButton } from "@/components/ui/PixelButton";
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
import { getOrCreateGuestToken } from "@/stores/guest-token";
import { type BoothMode, useBoothStore } from "@/stores/useBoothStore";

const PAGE_SIZE = 6;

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
 * berpaginasi + pembuatan room Duo via `POST /api/rooms`.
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
  const [page, setPage] = useState(1);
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
              ? "Endpoint pembuatan room (/api/rooms) belum aktif di server lokal. Kamu tetap bisa mencoba Mode Solo."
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

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:py-12">
      {/* Page Heading + Room Code Pill */}
      <div className="flex flex-col items-start justify-between gap-6 border-b-2 border-border-strong pb-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl space-y-2.5">
          <span className="inline-block border-2 border-border-strong bg-secondary px-2.5 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
            SOLO &amp; DUO • PERSIAPAN SESI
          </span>
          <h1 className="font-headline text-[24px] leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-[28px]">
            BUAT ROOM &amp; PILIH FRAME
          </h1>
          <p className="text-sm leading-relaxed font-medium text-on-surface-muted">
            Pilih ukuran grid dan template frame untuk sesi fotomu—bisa dipakai sendiri (Solo) maupun berdua bareng teman (Duo).
          </p>
        </div>

        {/* Room Code Pill */}
        {storeMode === "duo" ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 border-2 border-border-strong bg-surface-elevated py-1.5 pr-1.5 pl-4 shadow-pixel-sm sm:w-auto">
            <div className="flex items-center gap-2">
              <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
                KODE ROOM:
              </span>
              <span
                className={`font-mono text-xs font-semibold tracking-[0.06em] ${
                  roomCode ? "text-primary" : "text-on-surface-muted"
                }`}
              >
                {roomCode ? `#${roomCode}` : "OTOMATIS"}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyRoomCode}
              className="btn-arcade min-h-[36px] bg-secondary px-3 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary"
            >
              SALIN
            </button>
          </div>
        ) : (
          <div className="inline-flex min-h-[44px] items-center border-2 border-border-strong bg-tertiary-container px-4 py-2 font-headline text-xs font-bold tracking-[0.06em] text-on-surface shadow-pixel-sm">
            MODE SOLO • TANPA KODE ROOM
          </div>
        )}
      </div>

      {/* 4-Step Booth Stepper */}
      <BoothStepper activeStep={1} />

      {/* 2-Column Split Workspace */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Kiri: Pratinjau Frame + Mode Switcher + CTA */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <PixelWindow
            title="PRATINJAU_FRAME.EXE"
            showCursor
            rightSlot={
              <span className="border border-border-strong bg-secondary px-1.5 py-0.5 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
                {storeCols}×{storeRows}
              </span>
            }
            bodyClassName="flex min-h-[340px] items-center justify-center bg-surface-tinted px-6 py-10"
            footerSlot={
              <div className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
                    FRAME TERPILIH:
                  </span>
                  <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                    {storeCols}×{storeRows} • {selectedFrameMeta.name}
                  </span>
                </div>
                <p className="border-t-2 border-dashed border-border-subtle pt-2 text-xs leading-relaxed font-medium text-on-surface-muted">
                  Pilih mode di bawah: ajak teman lewat kode room (Duo) atau foto sendiri (Solo).
                </p>
              </div>
            }
          >
            <StripPreview
              key={`${storeCols}x${storeRows}-${storeFrame}`}
              gridCols={storeCols}
              gridRows={storeRows}
              frameStyle={storeFrame}
              mode="photos"
              footerLeft={selectedFrameMeta.name.toUpperCase()}
              footerRight={`${storeCols * storeRows} POSE`}
              animateChange
            />
          </PixelWindow>

          {/* Toggle Mode Duo / Solo */}
          <div
            role="group"
            aria-label="Pilih mode sesi"
            className="grid grid-cols-2 border-2 border-border-strong bg-surface-elevated shadow-pixel-sm"
          >
            <button
              type="button"
              aria-pressed={storeMode === "duo"}
              onClick={() => handleSelectMode("duo")}
              className={`min-h-[44px] cursor-pointer px-3 py-2.5 text-center font-headline text-xs font-bold tracking-[0.06em] text-on-surface transition-colors ${
                storeMode === "duo"
                  ? "bg-secondary"
                  : "bg-surface-elevated hover:bg-surface-tinted"
              }`}
            >
              MODE: DUO (2 ORANG)
            </button>
            <button
              type="button"
              aria-pressed={storeMode === "solo"}
              onClick={() => handleSelectMode("solo")}
              className={`min-h-[44px] cursor-pointer border-l-2 border-border-strong px-3 py-2.5 text-center font-headline text-xs font-bold tracking-[0.06em] text-on-surface transition-colors ${
                storeMode === "solo"
                  ? "bg-secondary"
                  : "bg-surface-elevated hover:bg-surface-tinted"
              }`}
            >
              MODE: SOLO (1 ORANG)
            </button>
          </div>

          <PixelButton
            variant="primary"
            fullWidth
            loading={creatingRoom}
            onClick={handleEnterStudio}
            className="py-4"
          >
            {creatingRoom
              ? "Membuat Room Duo..."
              : storeMode === "duo"
                ? "Masuk Ruang Foto Duo →"
                : "Mulai Sesi Foto Solo →"}
          </PixelButton>
        </div>

        {/* Kanan: Picker 36 Kombinasi Berpaginasi */}
        <section
          aria-label="Daftar pilihan frame"
          className="border-2 border-border-strong bg-surface-elevated shadow-pixel-lg lg:col-span-7"
        >
          {/* Picker Header + 2 Filter Dropdown */}
          <div className="space-y-3 border-b-2 border-border-strong bg-surface p-4">
            <div>
              <h2 className="font-headline text-[20px] leading-[1.25] text-on-surface">
                PILIH FRAME ROOM
              </h2>
              <p className="text-xs font-medium text-on-surface-muted">
                Menampilkan {paginated.items.length} dari {paginated.totalItems} pilihan frame
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="relative">
                <label htmlFor="filter-grid-size" className="sr-only">
                  Filter ukuran grid
                </label>
                <select
                  id="filter-grid-size"
                  value={gridFilter}
                  onChange={(e) => {
                    setGridFilter(e.target.value as GridPreset["id"] | "all");
                    setPage(1);
                  }}
                  className="min-h-[44px] w-full appearance-none border-2 border-border-strong bg-surface-elevated py-2.5 pr-10 pl-3 font-headline text-xs font-bold tracking-[0.06em] text-on-surface shadow-pixel-sm"
                >
                  <option value="all">Semua Ukuran</option>
                  {GRID_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.cols}×{preset.rows} — {preset.label}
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

              <div className="relative">
                <label htmlFor="filter-frame-category" className="sr-only">
                  Filter kategori bingkai
                </label>
                <select
                  id="filter-frame-category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(
                      e.target.value as "Semua" | FrameCategory,
                    );
                    setPage(1);
                  }}
                  className="min-h-[44px] w-full appearance-none border-2 border-border-strong bg-surface-elevated py-2.5 pr-10 pl-3 font-headline text-xs font-bold tracking-[0.06em] text-on-surface shadow-pixel-sm"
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
          </div>

          {/* Grid 6 Kartu per Halaman */}
          <div className="grid grid-cols-1 gap-4 bg-surface-tinted p-4 sm:grid-cols-2">
            {paginated.items.map((combo, index) => {
              const isSelected = combo.key === selectedKey;
              return (
                <button
                  key={`${paginated.page}-${gridFilter}-${categoryFilter}-${combo.key}`}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setStoreGrid(combo.grid.cols, combo.grid.rows);
                    setStoreFrame(combo.frame.id);
                  }}
                  style={{ animationDelay: `${index * 50}ms` }}
                  className={`btn-arcade animate-pixel-swirl-in flex min-h-[76px] w-full items-center gap-3.5 p-2.5 text-left ${
                    isSelected
                      ? "bg-secondary shadow-pixel-md"
                      : "bg-surface-elevated"
                  }`}
                >
                  <FrameMiniThumbnail
                    gridCols={combo.grid.cols}
                    gridRows={combo.grid.rows}
                    frameStyle={combo.frame.id}
                    className="w-16 shrink-0"
                  />

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate font-headline text-xs tracking-[0.05em] text-on-surface">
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
                      <p className="pt-0.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                        ✓ DIPILIH
                      </p>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Pagination Bar */}
          <div className="flex items-center justify-between gap-3 border-t-2 border-border-strong bg-surface-elevated px-4 py-2.5">
            <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
              HALAMAN {paginated.page} / {paginated.totalPages}
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!paginated.hasPrev}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                className="btn-arcade min-h-[44px] bg-surface-elevated px-3 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface disabled:opacity-40"
              >
                ← Prev
              </button>
              <button
                type="button"
                disabled={!paginated.hasNext}
                onClick={() =>
                  setPage((prev) => Math.min(paginated.totalPages, prev + 1))
                }
                className="btn-arcade min-h-[44px] bg-surface-elevated px-3 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
