"use client";

import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { useRef, type ReactNode } from "react";
import { SPRING_SCROLL_TRACK } from "@/lib/motion/presets";

export interface ScrollDepthLayerProps {
  children: ReactNode;
  /** Jarak geser vertikal (px) dari awal masuk viewport hingga keluar */
  offsetPx?: number;
  /** Rotasi tipis awal dalam derajat (misal -1.5 -> 0 -> 1) */
  tiltDeg?: number;
  className?: string;
}

/**
 * Pembungkus kedalaman scroll (*scroll-linked parallax*) berbasis GPU `transform`.
 * Membuat elemen kunci (seperti Tiket Photobox & Strip Dispenser) terasa
 * hidup dan bereaksi langsung saat pengguna menggulir halaman.
 */
export function ScrollDepthLayer({
  children,
  offsetPx = 26,
  tiltDeg = 0,
  className = "",
}: ScrollDepthLayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  const smoothProgress = useSpring(scrollYProgress, SPRING_SCROLL_TRACK);
  const y = useTransform(smoothProgress, [0, 0.5, 1], [offsetPx, 0, -offsetPx * 0.65]);
  const rotate = useTransform(
    smoothProgress,
    [0, 0.5, 1],
    [tiltDeg, 0, -tiltDeg * 0.5],
  );

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y, rotate }}>{children}</motion.div>
    </div>
  );
}
