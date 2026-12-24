"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EASE_OUT, SPRING_PLAYFUL } from "@/lib/motion/presets";

export interface CountdownOverlayProps {
  /** Angka hitung mundur aktif (`5`..`1`), atau `null` jika tidak sedang countdown */
  countdownValue: number | null;
  /** True sesaat (220ms) saat shutter menjepret pose */
  shutterFlash: boolean;
  /** True saat jendela rekaman klip Dual-GIF 10fps sedang aktif */
  isRecordingClip: boolean;
  /** Nomor pose saat ini (1-based) */
  activePoseNumber: number;
  /** Total pose sesuai grid (1..6) */
  totalPoses: number;
}

/**
 * Overlay HUD Countdown (`5...4...3...2...1...`), Flash Shutter, dan indikator `REC ●`
 * di atas kanvas kamera. Menggunakan font `Silkscreen` `#FFE066` + stroke `#2A121F`
 * + hard shadow `#D41E6C` sesuai `DESIGN.md` v1.3.
 */
export function CountdownOverlay({
  countdownValue,
  shutterFlash,
  isRecordingClip,
  activePoseNumber,
  totalPoses,
}: CountdownOverlayProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center overflow-hidden"
    >
      {/* Indikator REC saat sampling klip 10fps sebelum t = 0 */}
      <AnimatePresence>
        {isRecordingClip ? (
          <motion.div
            key="rec-indicator"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="absolute top-3 right-3 flex items-center gap-2 border-2 border-border-strong bg-error px-2.5 py-1 text-on-error shadow-pixel-sm"
          >
            <span
              aria-hidden="true"
              className="animate-arcade-led inline-block h-2.5 w-2.5 border border-border-strong bg-secondary"
            />
            <span className="font-headline text-[11px] font-bold tracking-[0.08em]">
              REC GIF
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Angka Countdown 5 -> 1 */}
      <AnimatePresence mode="popLayout">
        {countdownValue !== null ? (
          <motion.div
            key={`countdown-${countdownValue}`}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 1.45, y: -12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.72, y: 10 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.14 }
                : SPRING_PLAYFUL
            }
            className="flex flex-col items-center"
          >
            <span
              style={{
                WebkitTextStroke: "3px #2A121F",
                textShadow: "6px 6px 0px #D41E6C",
              }}
              className="font-headline text-[76px] leading-none font-bold text-secondary select-none sm:text-[96px]"
            >
              {countdownValue}
            </span>
            <span className="mt-2 border-2 border-border-strong bg-on-surface px-3 py-1 font-headline text-[11px] font-bold tracking-[0.08em] text-secondary shadow-pixel-sm">
              SIAP POSE {activePoseNumber} / {totalPoses}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Kilatan Shutter Putih Tajam saat pose terekam */}
      <AnimatePresence>
        {shutterFlash ? (
          <motion.div
            key="shutter-flash"
            initial={{ opacity: 0.92 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            aria-hidden="true"
            className="absolute inset-0 bg-surface-elevated"
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
