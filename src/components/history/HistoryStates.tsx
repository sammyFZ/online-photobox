"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelWindow } from "@/components/ui/PixelWindow";
import { EASE_OUT, SPRING_PLAYFUL } from "@/lib/motion/presets";

export interface HistoryEmptyStateProps {
  filteredMode: "all" | "solo" | "duo";
  onResetFilter?: () => void;
}

/**
 * Empty State Riwayat (Figma `13:1505` Card 2 — "Belum Ada Strip").
 */
export function HistoryEmptyState({
  filteredMode,
  onResetFilter,
}: HistoryEmptyStateProps) {
  const isFiltered = filteredMode !== "all";
  const modeLabel = filteredMode === "duo" ? "Mode Duo" : "Mode Solo";

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: EASE_OUT }}
      className="mx-auto w-full max-w-xl py-4"
    >
      <PixelWindow
        title="RIWAYAT_KOSONG.EXE"
        showCursor
        bodyClassName="bg-surface-elevated p-6 sm:p-8"
      >
        <div className="flex flex-col items-center gap-5 text-center">
          <motion.div
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={SPRING_PLAYFUL}
            className="bg-pixel-checker flex h-24 w-24 items-center justify-center border-2 border-border-strong shadow-pixel-sm"
          >
            <Image
              src="/icons/pixel/strip-empty.svg"
              alt=""
              width={48}
              height={48}
              className="h-12 w-12"
            />
          </motion.div>

          <div className="space-y-1.5">
            <h2 className="font-headline text-[22px] leading-[1.2] font-bold text-on-surface">
              {isFiltered
                ? `BELUM ADA STRIP ${modeLabel.toUpperCase()}`
                : "BELUM ADA STRIP"}
            </h2>
            <p className="mx-auto max-w-md text-sm leading-relaxed font-medium text-on-surface-muted">
              {isFiltered
                ? `Belum ada sesi foto aktif pada filter ${modeLabel}. Coba lihat semua mode atau buat sesi baru sekarang.`
                : "Semua hasil photo strip dan Dual-GIF yang kamu buat saat login akan otomatis muncul di sini selama 7 hari."}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {isFiltered && onResetFilter ? (
              <PixelButton variant="secondary" onClick={onResetFilter}>
                Tampilkan Semua Mode
              </PixelButton>
            ) : null}
            <PixelButton href="/create" variant="primary">
              + Buat Sesi Baru →
            </PixelButton>
          </div>
        </div>
      </PixelWindow>
    </motion.div>
  );
}

/**
 * Placeholder skeleton 3 kartu 16-bit tanpa layout shift saat memuat `/api/history`.
 */
export function HistorySkeletonGrid() {
  return (
    <div
      aria-label="Memuat daftar riwayat"
      aria-busy="true"
      className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
    >
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="border-2 border-border-strong bg-surface-elevated shadow-pixel-md"
        >
          <div className="flex items-center justify-between border-b-2 border-border-strong bg-surface-chrome px-4 py-2.5">
            <span className="h-3.5 w-28 bg-surface-elevated/80" />
            <span className="h-5 w-20 border border-border-strong bg-surface-elevated" />
          </div>
          <div className="flex h-[248px] items-center justify-center bg-surface-tinted p-4">
            <div className="h-[208px] w-[208px] border-2 border-border-subtle bg-surface-elevated" />
          </div>
          <div className="space-y-3 border-t-2 border-border-strong p-4">
            <div className="space-y-1.5">
              <div className="h-5 w-44 bg-surface-tinted" />
              <div className="h-3.5 w-56 bg-surface" />
            </div>
            <div className="flex gap-2">
              <div className="h-11 flex-1 border-2 border-border-subtle bg-surface" />
              <div className="h-11 w-20 border-2 border-border-subtle bg-surface" />
              <div className="h-11 w-11 border-2 border-border-subtle bg-surface" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
