"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export type PixelRevealVariant =
  | "pop"
  | "step-up"
  | "slide-left"
  | "slide-right"
  | "swirl";

export interface PixelRevealProps {
  children: ReactNode;
  variant?: PixelRevealVariant;
  delayMs?: number;
  className?: string;
}

const VARIANT_CLASSES: Record<PixelRevealVariant, string> = {
  pop: "animate-pixel-pop",
  "step-up": "animate-pixel-step-in",
  "slide-left": "animate-pixel-slide-left",
  "slide-right": "animate-pixel-slide-right",
  swirl: "animate-pixel-swirl-in",
};

/**
 * Pembungkus scroll-reveal 16-bit berbasis IntersectionObserver.
 * Hanya memicu animasi saat elemen benar-benar masuk viewport (tanpa timer paksa),
 * dan langsung menampilkan isi saat `prefers-reduced-motion` aktif.
 */
export function PixelReveal({
  children,
  variant = "pop",
  delayMs = 0,
  className = "",
}: PixelRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }

    const el = ref.current;
    if (!el) {
      setRevealed(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -36px 0px",
      },
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, []);

  const animClass = VARIANT_CLASSES[variant];

  return (
    <div
      ref={ref}
      style={revealed && delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
      className={`${revealed ? animClass : "opacity-0"} ${className}`.trim()}
    >
      {children}
    </div>
  );
}
