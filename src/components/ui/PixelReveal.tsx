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
  pop: { opacity: 0, y: 16, scale: 0.98 },
  "step-up": { opacity: 0, y: 18, scale: 0.98 },
  "slide-left": { opacity: 0, x: -18, y: 8 },
  "slide-right": { opacity: 0, x: 18, y: 8 },
};

/**
 * Pembungkus scroll-reveal ekspresif bergaya 16-bit arcade berbasis Motion (`whileInView`).
 * Memakai `amount: "some"` agar section yang sudah masuk viewport (termasuk above-the-fold)
 * langsung tampil penuh tanpa tampak pudar.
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
      viewport={{ once: true, amount: "some" }}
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
