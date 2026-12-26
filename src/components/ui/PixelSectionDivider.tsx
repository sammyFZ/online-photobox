"use client";

import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import { useRef } from "react";

export interface PixelSectionDividerProps {
  /** Warna latar section di atas pembatas */
  fromColor: string;
  /** Warna latar section di bawah pembatas */
  toColor: string;
  /** Warna aksen blok pixel dekoratif (opsional) */
  accentColor?: string;
  /** Arah gerak horizontal halus mengikuti scroll */
  driftDirection?: "left" | "right";
}

/**
 * Pembatas antar-section bergaya **16-Bit Stepped Pixel-Dither** (0px tajam, tanpa blur)
 * sebagai pengganti garis hitam lurus yang statis.
 * Deretan blok pixel bergeser halus secara horizontal mengikuti scroll pengguna.
 */
export function PixelSectionDivider({
  fromColor,
  toColor,
  accentColor = "#F2B6CE",
  driftDirection = "left",
}: PixelSectionDividerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"],
  });

  const driftX = useTransform(
    scrollYProgress,
    [0, 1],
    driftDirection === "left" ? [24, -24] : [-24, 24],
  );

  // Pola 2-baris pixel dither (tile 48x24px) — 100% persegi tajam 12x12px
  const svgPattern = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24" viewBox="0 0 48 24" shape-rendering="crispEdges">
      <rect x="0" y="0" width="48" height="12" fill="${fromColor}"/>
      <rect x="0" y="12" width="48" height="12" fill="${toColor}"/>
      <rect x="12" y="0" width="12" height="12" fill="${toColor}"/>
      <rect x="36" y="0" width="12" height="12" fill="${accentColor}"/>
      <rect x="0" y="12" width="12" height="12" fill="${fromColor}"/>
      <rect x="24" y="12" width="12" height="12" fill="${accentColor}"/>
    </svg>`,
  );

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{ backgroundColor: fromColor }}
      className="relative h-6 w-full overflow-hidden select-none"
    >
      <motion.div
        style={{
          x: prefersReducedMotion ? 0 : driftX,
          backgroundImage: `url("data:image/svg+xml,${svgPattern}")`,
          backgroundRepeat: "repeat-x",
          backgroundSize: "48px 24px",
        }}
        className="absolute inset-y-0 -right-12 -left-12"
      />
    </div>
  );
}
