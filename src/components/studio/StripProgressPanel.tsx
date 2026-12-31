"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { getFrameSwatchStyle } from "@/lib/canvas/frame-catalog";
import { getFrameStyleById, type FrameStyleId } from "@/lib/canvas/frame-styles";
import type { GridCols, GridRows } from "@/lib/canvas/grid-layout";
import { SPRING_PLAYFUL } from "@/lib/motion/presets";
import { PixelWindow } from "@/components/ui/PixelWindow";

export interface StripProgressPanelProps {
  gridCols: GridCols;
  gridRows: GridRows;
  frameStyle: FrameStyleId;
  /** Map poseIndex -> ObjectURL thumbnail untuk preview cepat tanpa simpan Base64 di Zustand */
  thumbnailUrls: Readonly<Record<number, string>>;
  activePoseIndex: number;
  /** Indeks pose terakhir (0-based) yang masih bisa diulang; pose lain otomatis terkunci */
  retakeablePoseIndex: number | null;
  isCapturing: boolean;
  modeLabel?: string;
  onRetakeLastPose: () => void;
  onContinueToBackground?: () => void;
}

/**
 * Panel kanan `STRIP_KAMU.EXE` pada Langkah 2 (`Ruang Foto Solo`, Figma `13:1368`).
 * - Menampilkan slot grid `1x1`..`2x3` terisi satu per satu.
 * - Hanya **pose terakhir** yang memiliki tombol ulangi; pose sebelumnya otomatis terkunci.
 */
export function StripProgressPanel({
  gridCols,
  gridRows,
  frameStyle,
  thumbnailUrls,
  activePoseIndex,
  retakeablePoseIndex,
  isCapturing,
  modeLabel = "DUOSNAP SOLO",
  onRetakeLastPose,
}: StripProgressPanelProps) {
  const prefersReducedMotion = useReducedMotion();
  const frameMeta = getFrameStyleById(frameStyle);
  const totalPoses = gridCols * gridRows;
  const capturedCount = Object.keys(thumbnailUrls).length;
  const allCaptured = capturedCount >= totalPoses;

  return (
    <PixelWindow
      title="STRIP_KAMU.EXE"
      liveLed={isCapturing}
      rightSlot={
        <span className="border-2 border-border-strong bg-secondary px-2 py-0.5 font-mono text-[11px] font-bold text-on-secondary">
          {capturedCount}/{totalPoses}
        </span>
      }
      bodyClassName="bg-surface-elevated p-4 sm:p-5"
      footerSlot={
        <div className="flex items-start gap-2.5 bg-surface-tinted px-4 py-3 text-xs leading-relaxed text-on-surface-muted">
          <Image
            src="/icons/pixel/spark-star.svg"
            alt=""
            width={16}
            height={16}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <p>
            Setiap klik tombol foto merekam{" "}
            <strong className="text-on-surface">1 pose</strong> (jeda 5 detik +
            klip Dual-GIF 10fps). Pose sebelumnya otomatis terkunci saat lanjut.
          </p>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Info ringkas frame & grid aktif */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-dashed border-border-subtle pb-3">
          <div>
            <p className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
              {frameMeta.name.toUpperCase()}
            </p>
            <p className="font-mono text-[11px] text-on-surface-muted">
              Grid {gridCols}×{gridRows} • {totalPoses} Pose
            </p>
          </div>
          <span className="border-2 border-border-strong bg-surface px-2 py-1 font-headline text-[10px] font-bold tracking-[0.06em] text-primary">
            {allCaptured ? "SIAP EDIT" : isCapturing ? "MEREKAM" : "MENUNGGU"}
          </span>
        </div>

        {/* Kartu Strip Progres */}
        <div
          style={getFrameSwatchStyle(frameStyle)}
          className="mx-auto w-full max-w-[300px] border-2 border-border-strong p-3 shadow-pixel-md"
        >
          <div
            className="grid gap-2"
            style={{
              gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: totalPoses }, (_, index) => {
              const thumbUrl = thumbnailUrls[index];
              const isCurrentSlot = !allCaptured && index === activePoseIndex;
              const isRetakeable =
                !isCapturing && thumbUrl && index === retakeablePoseIndex;
              const isLocked = Boolean(thumbUrl) && index !== retakeablePoseIndex;

              return (
                <div
                  key={index}
                  className={`relative aspect-[4/3] w-full overflow-hidden border-2 bg-surface ${
                    isCurrentSlot
                      ? "border-primary shadow-[0_0_0_2px_#FFE066]"
                      : "border-border-strong"
                  }`}
                >
                  {thumbUrl ? (
                    <motion.div
                      key={`${index}-${thumbUrl}`}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0.7 }
                          : { opacity: 0, scale: 0.86 }
                      }
                      animate={{ opacity: 1, scale: 1 }}
                      transition={SPRING_PLAYFUL}
                      className="group relative h-full w-full"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbUrl}
                        alt={`Hasil pose ${index + 1}`}
                        className="h-full w-full bg-surface-tinted object-cover"
                      />
                      <span
                        className={`absolute top-1 left-1 inline-flex items-center gap-1 border border-border-strong px-1 py-0.5 font-mono text-[9px] font-bold ${
                          isLocked
                            ? "bg-surface-elevated text-on-surface-muted"
                            : "bg-tertiary-container text-on-surface"
                        }`}
                      >
                        {isLocked ? (
                          <Image
                            src="/icons/pixel/lock.svg"
                            alt=""
                            width={9}
                            height={9}
                            className="h-2.5 w-2.5"
                          />
                        ) : (
                          "✓"
                        )}
                        <span>#{index + 1}</span>
                      </span>
                      {isRetakeable ? (
                        <button
                          type="button"
                          onClick={onRetakeLastPose}
                          title={`Ulangi Pose ${index + 1}`}
                          aria-label={`Ulangi Pose ${index + 1}`}
                          className="absolute right-1 bottom-1 inline-flex h-7 w-7 cursor-pointer items-center justify-center border-2 border-border-strong bg-surface-elevated opacity-95 shadow-pixel-sm transition-transform hover:bg-secondary active:scale-95"
                        >
                          <Image
                            src="/icons/pixel/retake.svg"
                            alt=""
                            width={12}
                            height={12}
                            className="h-3 w-3"
                          />
                        </button>
                      ) : null}
                    </motion.div>
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-center">
                      <span
                        className={`font-headline text-[11px] font-bold tracking-[0.06em] ${
                          isCurrentSlot
                            ? "text-primary"
                            : "text-on-surface-muted"
                        }`}
                      >
                        POSE {index + 1}
                      </span>
                      {isCurrentSlot ? (
                        <span className="border border-border-strong bg-secondary px-1.5 py-0.5 font-mono text-[9px] font-bold text-on-secondary">
                          {isCapturing ? "AKTIF" : "BERIKUTNYA"}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div
            style={{
              backgroundColor: frameMeta.footerBg,
              color: frameMeta.footerTextColor,
            }}
            className="mt-2.5 flex items-center justify-between gap-2 border-2 border-border-strong px-2.5 py-1.5"
          >
            <span className="truncate font-headline text-[10px] font-bold tracking-[0.06em]">
              {modeLabel}
            </span>
            <span className="shrink-0 font-mono text-[10px] font-bold">
              {gridCols}×{gridRows}
            </span>
          </div>
        </div>

        {/* Status Selesai (tanpa tombol CTA kembar — tombol utama ada di bawah kamera) */}
        {allCaptured ? (
          <div className="space-y-2">
            <div className="border-2 border-border-strong bg-tertiary-container px-3 py-2.5 text-center font-headline text-[11px] font-bold tracking-[0.05em] text-on-surface shadow-pixel-sm">
              ✓ SEMUA {totalPoses} POSE LENGKAP!
            </div>
            <p className="text-center font-mono text-[11px] text-on-surface-muted">
              {retakeablePoseIndex !== null && !isCapturing ? (
                <>
                  Masih bisa ulangi <strong>Pose #{retakeablePoseIndex + 1}</strong>,
                  atau klik{" "}
                  <strong className="text-on-surface">
                    Lanjut Atur Background →
                  </strong>{" "}
                  di bawah kamera.
                </>
              ) : (
                <>
                  Klik{" "}
                  <strong className="text-on-surface">
                    Lanjut Atur Background →
                  </strong>{" "}
                  di bawah kamera.
                </>
              )}
            </p>
          </div>
        ) : retakeablePoseIndex !== null ? (
          <p className="text-center font-mono text-[11px] text-on-surface-muted">
            Pose #{retakeablePoseIndex + 1} bisa diulang. Klik{" "}
            <strong>Lanjut Pose</strong> untuk mengunci &amp; lanjut ke frame
            berikutnya.
          </p>
        ) : null}
      </div>
    </PixelWindow>
  );
}
