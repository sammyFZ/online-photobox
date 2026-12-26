"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { SPRING_SCROLL_REVEAL } from "@/lib/motion/presets";

export type PixelRevealVariant =
  | "pop"
  | "step-up"
  | "slide-left"
  | "slide-right";

export interface PixelRevealProps {
  children: ReactNode;
  variant?: PixelRevealVariant;
  delayMs?: number;
  className?: string;
}

const INITIAL_BY_VARIANT: Record<
  PixelRevealVariant,
  { opacity: number; x?: number; y?: number; scale?: number }
> = {
  pop: { opacity: 0, y: 32, scale: 0.94 },
  "step-up": { opacity: 0, y: 36, scale: 0.97 },
  "slide-left": { opacity: 0, x: -34, y: 12 },
  "slide-right": { opacity: 0, x: 34, y: 12 },
};

/**
 * Pembungkus scroll-reveal ekspresif bergaya 16-bit arcade berbasis Motion (`whileInView`).
 * Menggunakan spring arcade agar terasa hidup saat pengguna menggulir halaman,
 * dan otomatis meredam gerakan saat `prefers-reduced-motion` aktif.
 */
export function PixelReveal({
  children,
  variant = "pop",
  delayMs = 0,
  className = "",
}: PixelRevealProps) {
  return (
    <motion.div
      initial={INITIAL_BY_VARIANT[variant]}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{
        ...SPRING_SCROLL_REVEAL,
        delay: delayMs / 1000,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
