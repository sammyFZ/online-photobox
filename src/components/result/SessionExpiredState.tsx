"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelWindow } from "@/components/ui/PixelWindow";
import { EASE_OUT } from "@/lib/motion/presets";
import type { SessionLoadErrorKind } from "@/lib/share/session-share";

export interface SessionExpiredStateProps {
  kind: SessionLoadErrorKind;
  message?: string | null;
  onRetry?: () => void;
}

/**
 * Tampilan `410 Gone` (`TAUTAN_KEDALUWARSA.EXE`), `404` (`SESI_TIDAK_DITEMUKAN.EXE`),
 * dan galat jaringan pada halaman `/s/[id]` (selaras Figma `13:1505` & `DESIGN.md`).
 */
export function SessionExpiredState({
  kind,
  message,
  onRetry,
}: SessionExpiredStateProps) {
  const isExpired = kind === "expired";
  const isNotFound = kind === "not_found";

  const windowTitle = isExpired
    ? "TAUTAN_KEDALUWARSA.EXE"
    : isNotFound
      ? "SESI_TIDAK_DITEMUKAN.EXE"
      : "GALAT_MUAT_HASIL.EXE";

  const badgeText = isExpired
    ? "HTTP 410 • PRIVASI 7 HARI"
    : isNotFound
      ? "HTTP 404 • TAUTAN TIDAK ADA"
      : "KONEKSI TERGANGGU";

  const heading = isExpired
    ? "FOTO INI SUDAH KEDALUWARSA"
    : isNotFound
      ? "HASIL FOTO TIDAK DITEMUKAN"
      : "GAGAL MEMUAT HASIL FOTO";

  const description =
    message ??
    (isExpired
      ? "Demi privasi kamu dan temanmu, semua photo strip PNG serta Dual-GIF di DuoSnap otomatis dihapus permanen setelah 7 hari."
      : isNotFound
        ? "Tautan sesi foto ini mungkin salah ketik, sudah dihapus pemiliknya, atau belum selesai diproses."
        : "Terjadi gangguan koneksi saat mengambil data sesi foto. Coba muat ulang sebentar lagi.");

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE_OUT }}
      className="mx-auto w-full max-w-xl py-8 sm:py-12"
    >
      <PixelWindow
        title={windowTitle}
        showCursor
        bodyClassName="bg-surface-elevated p-6 sm:p-8"
      >
        <div className="flex flex-col items-center gap-5 text-center">
          <div
            className={`flex h-16 w-16 items-center justify-center border-2 border-border-strong shadow-pixel-sm ${
              isExpired
                ? "bg-secondary"
                : isNotFound
                  ? "bg-primary-container"
                  : "bg-error-container"
            }`}
          >
            <Image
              src={
                isExpired
                  ? "/icons/pixel/clock-7d.svg"
                  : isNotFound
                    ? "/icons/pixel/strip-empty.svg"
                    : "/icons/pixel/alert.svg"
              }
              alt=""
              width={32}
              height={32}
              className="h-8 w-8"
            />
          </div>

          <div className="space-y-2">
            <span
              className={`inline-block border-2 px-2.5 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] ${
                isExpired
                  ? "border-border-strong bg-secondary text-on-secondary"
                  : "border-error bg-error-container text-error"
              }`}
            >
              {badgeText}
            </span>
            <h1 className="font-headline text-xl leading-snug font-bold text-on-surface sm:text-2xl">
              {heading}
            </h1>
            <p className="mx-auto max-w-md text-sm leading-relaxed font-medium text-on-surface-muted">
              {description}
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 pt-2 sm:flex-row">
            {kind === "error" && onRetry ? (
              <PixelButton variant="primary" fullWidth onClick={onRetry}>
                Coba Muat Ulang
              </PixelButton>
            ) : (
              <PixelButton href="/create" variant="primary" fullWidth>
                Buat Sesi Baru →
              </PixelButton>
            )}
            <PixelButton href="/" variant="secondary" fullWidth>
              ← Ke Beranda
            </PixelButton>
          </div>
        </div>
      </PixelWindow>
    </motion.div>
  );
}
