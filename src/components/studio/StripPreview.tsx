import Image from "next/image";
import { getFrameSwatchStyle } from "@/lib/canvas/frame-catalog";
import {
  getFrameStyleById,
  type FrameStyleId,
} from "@/lib/canvas/frame-styles";
import type { GridCols, GridRows } from "@/lib/canvas/grid-layout";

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
  spotlightLoop?: boolean;
  className?: string;
}

/**
 * Komponen pratinjau strip photobox dinamis (`1x1` sampai `2x3`)
 * yang digunakan di Landing Page, Katalog `/templates`, dan Buat Room `/create`.
 */
export function StripPreview({
  gridCols,
  gridRows,
  frameStyle,
  mode = "photos",
  footerLeft,
  footerRight,
  animateChange = false,
  spotlightLoop = false,
  className = "",
}: StripPreviewProps) {
  const frameMeta = getFrameStyleById(frameStyle);
  const poseCount = gridCols * gridRows;
  const maxWidthClass = gridCols === 1 ? "max-w-[200px]" : "max-w-[280px]";

  const resolvedFooterLeft =
    footerLeft ?? frameMeta.name.toUpperCase();
  const resolvedFooterRight =
    footerRight ?? `${gridCols}×${gridRows} GRID`;

  return (
    <div
      style={getFrameSwatchStyle(frameStyle)}
      className={`relative w-full ${maxWidthClass} border-2 border-border-strong p-3 shadow-pixel-md ${
        animateChange ? "animate-pixel-strip-pop" : ""
      } ${className}`}
    >
      <div className="relative">
        <div
          className="grid gap-1.5"
          style={{
            gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: poseCount }, (_, index) => {
            const photo = DEMO_PHOTOS[index % DEMO_PHOTOS.length] ?? DEMO_PHOTOS[0];
            return (
              <div
                key={index}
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
                  <div className="flex h-full w-full items-center justify-center p-1">
                    <span className="font-headline text-[11px] font-bold tracking-[0.06em] text-primary sm:text-xs">
                      POSE {index + 1}
                    </span>
                  </div>
                )}
                {spotlightLoop ? (
                  <span
                    aria-hidden="true"
                    style={{ animationDelay: `${index}s` }}
                    className="animate-pixel-pose-spotlight pointer-events-none absolute inset-0 border-4 border-secondary"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
        {animateChange ? (
          <span
            aria-hidden="true"
            className="animate-pixel-shutter pointer-events-none absolute inset-0 bg-surface-elevated"
          />
        ) : null}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-2 border-border-strong bg-surface-elevated px-2.5 py-1.5">
        <span className="truncate font-headline text-[11px] font-bold tracking-[0.06em] text-on-surface">
          {resolvedFooterLeft}
        </span>
        <span className="shrink-0 font-headline text-[11px] font-bold tracking-[0.06em] text-primary">
          {resolvedFooterRight}
        </span>
      </div>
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
