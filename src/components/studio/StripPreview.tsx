"use client";

import Image from "next/image";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import type { PointerEvent } from "react";
import { getFrameSwatchStyle } from "@/lib/canvas/frame-catalog";
import {
  getFrameStyleById,
  type FrameStyleId,
} from "@/lib/canvas/frame-styles";
import type { GridCols, GridRows } from "@/lib/canvas/grid-layout";
import {
  EASE_OUT,
  SPRING_PLAYFUL,
  SPRING_TILT,
} from "@/lib/motion/presets";

const DEMO_PHOTOS = [
  {
    src: "/images/demo/pose-1.png",
    alt: "Pose 1: Dua sahabat berpose peace sign di latar pink kotak-kotak",
  },
  {
    src: "/images/demo/pose-2.png",
    alt: "Pose 2: Dua sahabat membuat gestur hati bersama",
  },
  {
    src: "/images/demo/pose-3.png",
    alt: "Pose 3: Dua sahabat memakai kacamata retro pink",
  },
  {
    src: "/images/demo/pose-4.png",
    alt: "Pose 4: Dua sahabat tertawa lepas bersama",
  },
] as const;

export interface StripPreviewProps {
  gridCols: GridCols;
  gridRows: GridRows;
  frameStyle: FrameStyleId;
  mode?: "photos" | "placeholders";
  footerLeft?: string;
  footerRight?: string;
  animateChange?: boolean;
  /** Aktifkan efek 3D pixel tilt halus saat pointer diarahkan (khusus desktop) */
  interactiveTilt?: boolean;
  className?: string;
}

/**
 * Komponen pratinjau strip photobox dinamis (`1x1` sampai `2x3`)
 * dengan animasi "cartridge swap & shutter flash" yang tajam saat mengganti bingkai/grid.
 */
export function StripPreview({
  gridCols,
  gridRows,
  frameStyle,
  mode = "photos",
  footerLeft,
  footerRight,
  animateChange = false,
  interactiveTilt = false,
  className = "",
}: StripPreviewProps) {
  const prefersReducedMotion = useReducedMotion();
  const frameMeta = getFrameStyleById(frameStyle);
  const poseCount = gridCols * gridRows;
  const maxWidthClass = gridCols === 1 ? "max-w-[200px]" : "max-w-[272px]";

  const resolvedFooterLeft = footerLeft ?? frameMeta.name.toUpperCase();
  const resolvedFooterRight = footerRight ?? `${gridCols}×${gridRows} GRID`;

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, SPRING_TILT);
  const rotateY = useSpring(rawRotateY, SPRING_TILT);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!interactiveTilt || prefersReducedMotion || event.pointerType !== "mouse") {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const normX = (event.clientX - rect.left) / rect.width - 0.5;
    const normY = (event.clientY - rect.top) / rect.height - 0.5;
    rawRotateY.set(normX * 9);
    rawRotateX.set(-normY * 8);
  }

  function handlePointerLeave() {
    rawRotateX.set(0);
    rawRotateY.set(0);
  }

  const animKey = animateChange
    ? `${gridCols}x${gridRows}-${frameStyle}-${mode}`
    : undefined;

  return (
    <div
      style={interactiveTilt ? { perspective: 800 } : undefined}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`w-full ${maxWidthClass}`}
    >
      <motion.div
        key={animKey}
        initial={
          animateChange
            ? prefersReducedMotion
              ? { opacity: 0.75 }
              : { opacity: 0.82, scale: 0.93, y: 12 }
            : false
        }
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_PLAYFUL}
        style={{
          ...getFrameSwatchStyle(frameStyle),
          ...(interactiveTilt && !prefersReducedMotion
            ? { rotateX, rotateY }
            : {}),
        }}
        className={`relative w-full border-2 border-border-strong p-3 shadow-pixel-md ${className}`}
      >
        <div className="relative">
          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: poseCount }, (_, index) => {
              const photo =
                DEMO_PHOTOS[index % DEMO_PHOTOS.length] ?? DEMO_PHOTOS[0];
              return (
                <motion.div
                  key={index}
                  initial={
                    animateChange && !prefersReducedMotion
                      ? { opacity: 0, scale: 0.94 }
                      : false
                  }
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{
                    duration: 0.2,
                    delay: animateChange ? Math.min(index * 0.035, 0.14) : 0,
                    ease: EASE_OUT,
                  }}
                  className="relative aspect-[4/3] w-full overflow-hidden border-2 border-border-strong bg-surface-elevated"
                >
                  {mode === "photos" ? (
                    <Image
                      src={photo.src}
                      alt={photo.alt}
                      width={320}
                      height={240}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-surface p-1">
                      <span className="font-headline text-[11px] font-bold tracking-[0.06em] text-primary sm:text-xs">
                        POSE {index + 1}
                      </span>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>

          {/* Crisp micro-shutter flash saat ganti kombinasi frame/grid */}
          {animateChange && !prefersReducedMotion ? (
            <motion.span
              aria-hidden="true"
              initial={{ opacity: 0.7 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: EASE_OUT }}
              className="pointer-events-none absolute inset-0 bg-surface-elevated"
            />
          ) : null}
        </div>

        <div
          style={{
            backgroundColor: frameMeta.footerBg,
            color: frameMeta.footerTextColor,
          }}
          className="mt-2 flex items-center justify-between gap-2 border-2 border-border-strong px-2 py-1.5"
        >
          <span className="truncate font-headline text-[10px] font-bold tracking-[0.04em]">
            {resolvedFooterLeft}
          </span>
          <span className="shrink-0 font-headline text-[10px] font-bold tracking-[0.05em] opacity-90">
            {resolvedFooterRight}
          </span>
        </div>
      </motion.div>
    </div>
  );
}

export interface FrameMiniThumbnailProps {
  gridCols: GridCols;
  gridRows: GridRows;
  frameStyle: FrameStyleId;
  showWatermark?: boolean;
  className?: string;
}

/**
 * Miniatur ikon strip untuk kartu pilihan 36 kombinasi di `/create` dan `/templates`.
 */
export function FrameMiniThumbnail({
  gridCols,
  gridRows,
  frameStyle,
  showWatermark = false,
  className = "",
}: FrameMiniThumbnailProps) {
  const poseCount = gridCols * gridRows;

  return (
    <div
      style={getFrameSwatchStyle(frameStyle)}
      className={`border-2 border-border-strong p-1.5 ${className}`}
      aria-hidden="true"
    >
      <div
        className="grid gap-0.5"
        style={{
          gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: poseCount }, (_, index) => (
          <div
            key={index}
            className="aspect-[4/3] w-full border border-border-strong bg-surface-elevated"
          />
        ))}
      </div>
      {showWatermark ? (
        <div className="mt-1 border border-border-strong bg-surface-elevated px-1 py-0.5">
          <span className="block font-headline text-[9px] leading-none text-on-surface">
            DUOSNAP
          </span>
        </div>
      ) : null}
    </div>
  );
}
