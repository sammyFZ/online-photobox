"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { formatSessionTimer } from "@/lib/canvas/compositor";
import { EASE_OUT } from "@/lib/motion/presets";

export interface SessionTimerProps {
  remainingSec: number;
  totalSec?: number;
  className?: string;
}

/**
 * Timer batas sesi 5 menit (`05:00`) di bilah atas studio (`PRD` & `DESIGN.md`).
 * - Berubah menjadi warna urgent merah (`#FFE0E4` / `#D92638`) saat sisa < 60 detik.
 * - Menggunakan `JetBrains Mono` dengan `tabular-nums` agar lebar angka tidak goyang (zero CLS).
 */
export function SessionTimer({
  remainingSec,
  totalSec = 300,
  className = "",
}: SessionTimerProps) {
  const isUrgent = remainingSec <= 60;
  const progressRatio = Math.max(0, Math.min(1, remainingSec / totalSec));

  return (
    <div
      role="timer"
      aria-live={isUrgent ? "assertive" : "off"}
      aria-label={`Sisa waktu sesi ${formatSessionTimer(remainingSec)}`}
      className={`relative inline-flex min-h-[40px] shrink-0 flex-col justify-center overflow-hidden border-2 px-2 py-2 shadow-pixel-sm transition-colors duration-200 sm:px-3 ${
        isUrgent
          ? "border-error bg-error-container text-error"
          : "border-border-strong bg-surface-elevated text-on-surface"
      } ${className}`}
    >
      <div className="flex flex-nowrap items-center gap-1 whitespace-nowrap sm:gap-2">
        <Image
          src="/icons/pixel/clock-7d.svg"
          alt=""
          width={16}
          height={16}
          className="h-4 w-4 shrink-0"
        />
        <span className="whitespace-nowrap font-headline text-xs font-bold tracking-[0.04em] uppercase opacity-80">
          SISA SESI
        </span>
        <motion.span
          key={isUrgent ? `urgent-${remainingSec}` : "normal"}
          initial={isUrgent ? { scale: 1.12 } : false}
          animate={{ scale: 1 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="font-mono text-sm font-bold tracking-[0.04em] tabular-nums"
        >
          {formatSessionTimer(remainingSec)}
        </motion.span>
      </div>

      {/* Bilah progres tipis di dasar badge timer */}
      <div
        aria-hidden="true"
        className="mt-1 h-1 w-full bg-surface-tinted"
      >
        <div
          style={{
            transform: `scaleX(${progressRatio})`,
            transformOrigin: "left center",
          }}
          className={`h-full w-full transition-transform duration-500 ease-linear ${
            isUrgent ? "bg-error" : "bg-primary"
          }`}
        />
      </div>
    </div>
  );
}
