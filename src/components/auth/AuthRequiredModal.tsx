"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelModal } from "@/components/ui/PixelModal";
import { SPRING_PLAYFUL } from "@/lib/motion/presets";

export interface AuthRequiredModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Pop-up Auth Required (Figma `13:1505` Modal 3 — "Riwayat Belum Bisa Dibuka").
 * Muncul di atas halaman saat ini ketika pengguna tamu menekan menu `Riwayat`,
 * sehingga pengguna tetap berada di halaman asalnya tanpa masuk ke panel `/history`.
 */
export function AuthRequiredModal({ open, onClose }: AuthRequiredModalProps) {
  return (
    <PixelModal
      open={open}
      title="AKSES_RIWAYAT.EXE"
      onClose={onClose}
    >
      <div className="flex flex-col items-center gap-5 text-center">
        {/* Pixel Lock Badge dengan micro lock-jiggle saat modal muncul */}
        <motion.div
          initial={{ scale: 0.92, rotate: -4 }}
          animate={{ scale: 1, rotate: [0, -5, 4, -2, 0] }}
          transition={{
            scale: SPRING_PLAYFUL,
            rotate: { duration: 0.42, delay: 0.1 },
          }}
          className="flex h-16 w-16 items-center justify-center border-2 border-border-strong bg-secondary shadow-pixel-sm"
        >
          <Image
            src="/icons/pixel/lock.svg"
            alt=""
            width={32}
            height={32}
            className="h-8 w-8"
          />
        </motion.div>

        <div className="space-y-2">
          <span className="inline-block border-2 border-border-strong bg-primary-container px-2.5 py-0.5 font-headline text-[11px] font-bold tracking-[0.06em] text-on-primary-container">
            KHUSUS AKUN TERDAFTAR
          </span>
          <h2 className="font-headline text-[20px] leading-[1.2] font-bold text-on-surface sm:text-[22px]">
            RIWAYAT BELUM BISA DIBUKA
          </h2>
          <p className="mx-auto max-w-md text-sm leading-relaxed font-medium text-on-surface-muted">
            Masuk atau daftar akun gratis untuk menyimpan dan membuka kembali photo strip PNG serta Dual-GIF selama 7 hari dari HP maupun laptop.
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:flex-row">
          <PixelButton
            href="/login?next=%2Fhistory"
            variant="primary"
            fullWidth
            onClick={onClose}
          >
            Masuk Akun
          </PixelButton>
          <PixelButton
            href="/register?next=%2Fhistory"
            variant="secondary"
            fullWidth
            onClick={onClose}
          >
            Buat Akun
          </PixelButton>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-border-subtle pt-3.5 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[36px] cursor-pointer items-center font-headline text-[11px] font-bold tracking-[0.05em] text-on-surface-muted hover:text-on-surface"
          >
            ← Tetap di Halaman Ini
          </button>
          <a
            href="/create"
            onClick={onClose}
            className="inline-flex min-h-[36px] items-center font-headline text-[11px] font-bold tracking-[0.05em] text-primary underline decoration-2 underline-offset-4 hover:text-primary-hover"
          >
            Foto sebagai Tamu →
          </a>
        </div>
      </div>
    </PixelModal>
  );
}
