"use client";

import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { PixelButton } from "@/components/ui/PixelButton";
import {
  TRANSITION_OVERLAY_ENTER,
  TRANSITION_OVERLAY_EXIT,
} from "@/lib/motion/presets";

export type OfflineBannerKind =
  | "browser_offline"
  | "reconnecting"
  | "peer_left"
  | "livekit_unavailable";

export interface OfflineBannerProps {
  kind: OfflineBannerKind | null;
  onReconnect?: () => void;
  onDismiss?: () => void;
  reconnecting?: boolean;
}

const BANNER_COPY: Record<
  OfflineBannerKind,
  { badge: string; title: string; detail: string; tone: "error" | "warning" }
> = {
  browser_offline: {
    badge: "OFFLINE",
    title: "KONEKSI INTERNET TERPUTUS",
    detail:
      "Periksa Wi-Fi atau data seluler kamu. Sesi akan otomatis tersambung kembali begitu internet aktif.",
    tone: "error",
  },
  reconnecting: {
    badge: "RECONNECTING",
    title: "MENYAMBUNGKAN ULANG KE ROOM...",
    detail:
      "Sinyal video atau Realtime sempat goyang. Jangan tutup halaman, pose kamu tetap aman di memori.",
    tone: "warning",
  },
  peer_left: {
    badge: "TEMAN TERPUTUS",
    title: "TEMAN KAMU SEDANG TERPUTUS DARI ROOM",
    detail:
      "Tunggu sebentar agar temanmu kembali masuk lewat tautan atau kode room yang sama.",
    tone: "warning",
  },
  livekit_unavailable: {
    badge: "INFO VIDEO",
    title: "SERVER VIDEO LIVEKIT BELUM AKTIF",
    detail:
      "Kamera lokal & sinkronisasi Realtime tetap berjalan normal. Pastikan NEXT_PUBLIC_LIVEKIT_URL terisi untuk streaming video 2 arah.",
    tone: "warning",
  },
};

/**
 * Reconnecting / Offline Banner 16-bit (Figma `13:1505` Section 2).
 * - Muncul kondisional dengan `AnimatePresence` (exit lebih cepat dari enter).
 * - Hormati `prefers-reduced-motion` dan target sentuh `>= 44px`.
 */
export function OfflineBanner({
  kind,
  onReconnect,
  onDismiss,
  reconnecting = false,
}: OfflineBannerProps) {
  const prefersReducedMotion = useReducedMotion();
  const copy = kind ? BANNER_COPY[kind] : null;

  return (
    <AnimatePresence>
      {kind && copy ? (
        <motion.div
          key={kind}
          role="status"
          aria-live="polite"
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, y: -8, filter: "blur(2px)" }
          }
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={
            prefersReducedMotion
              ? { opacity: 0, transition: { duration: 0.1 } }
              : {
                  opacity: 0,
                  y: -6,
                  filter: "blur(2px)",
                  transition: TRANSITION_OVERLAY_EXIT,
                }
          }
          transition={TRANSITION_OVERLAY_ENTER}
          className={`mb-4 flex flex-col gap-3 border-2 p-3.5 shadow-pixel-sm sm:flex-row sm:items-center sm:justify-between ${
            copy.tone === "error"
              ? "border-error bg-error-container text-on-surface"
              : "border-border-strong bg-secondary text-on-secondary"
          }`}
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-border-strong bg-surface-elevated">
              <Image
                src="/icons/pixel/alert.svg"
                alt=""
                width={18}
                height={18}
                aria-hidden="true"
                className="h-[18px] w-[18px]"
              />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="border border-border-strong bg-surface-elevated px-1.5 py-0.5 font-headline text-[9px] font-bold tracking-[0.06em] text-on-surface">
                  {copy.badge}
                </span>
                <p className="font-headline text-xs font-bold tracking-[0.04em]">
                  {copy.title}
                </p>
              </div>
              <p className="text-xs leading-relaxed opacity-90">{copy.detail}</p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onReconnect && kind !== "livekit_unavailable" ? (
              <PixelButton
                variant="secondary"
                size="sm"
                loading={reconnecting}
                onClick={onReconnect}
              >
                Sambungkan Ulang
              </PixelButton>
            ) : null}
            {onDismiss && kind === "livekit_unavailable" ? (
              <PixelButton variant="secondary" size="sm" onClick={onDismiss}>
                Tutup Info
              </PixelButton>
            ) : null}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
