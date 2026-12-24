"use client";

import Image from "next/image";
import type { SegmenterStatus } from "@/lib/mediapipe/segmenter";
import type { BoothTransforms, CaptureStatus } from "@/stores/useBoothStore";
import { PixelButton } from "@/components/ui/PixelButton";

export interface CameraControlsProps {
  transforms: BoothTransforms;
  captureStatus: CaptureStatus;
  capturedCount: number;
  totalPoses: number;
  segmenterStatus: SegmenterStatus;
  cameraCount: number;
  isDemoCamera: boolean;
  onToggleMirror: () => void;
  onToggleBgRemoval: () => void;
  onScaleChange: (scale: number) => void;
  onSwitchCamera: () => void;
  onStartCapture: () => void;
  onRetakeAll: () => void;
  onContinueToBackground: () => void;
}

/**
 * Toolbar kontrol studio kamera 16-bit (responsif mobile 375px & desktop 1440px).
 * Semua tombol memenuhi target sentuh minimal `44x44px` tanpa teks terpotong.
 */
export function CameraControls({
  transforms,
  captureStatus,
  capturedCount,
  totalPoses,
  segmenterStatus,
  cameraCount,
  isDemoCamera,
  onToggleMirror,
  onToggleBgRemoval,
  onScaleChange,
  onSwitchCamera,
  onStartCapture,
  onRetakeAll,
  onContinueToBackground,
}: CameraControlsProps) {
  const isBusy =
    captureStatus === "countdown" ||
    captureStatus === "capturing" ||
    captureStatus === "processing";
  const isComplete = capturedCount >= totalPoses;

  const bgRemovalLabel = !transforms.bgRemovalEnabled
    ? "HAPUS BG: OFF"
    : segmenterStatus === "loading"
      ? "AI MEMUAT..."
      : segmenterStatus === "unavailable" && !isDemoCamera
        ? "AI OFFLINE"
        : "HAPUS BG: ON";

  return (
    <div className="space-y-3">
      {/* Baris 1: Toggle Mirror, Hapus BG, Ganti Kamera, & Ulangi */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={isBusy}
          onClick={onToggleMirror}
          aria-pressed={transforms.mirror}
          className={`btn-arcade inline-flex min-h-[44px] items-center gap-2 px-3 py-2 font-headline text-[11px] font-bold tracking-[0.06em] shadow-pixel-sm ${
            transforms.mirror
              ? "bg-secondary text-on-secondary"
              : "bg-surface-elevated text-on-surface"
          }`}
        >
          <Image
            src="/icons/pixel/mirror.svg"
            alt=""
            width={16}
            height={16}
            className="h-4 w-4 shrink-0"
          />
          <span>MIRROR: {transforms.mirror ? "ON" : "OFF"}</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={onToggleBgRemoval}
          aria-pressed={transforms.bgRemovalEnabled}
          className={`btn-arcade inline-flex min-h-[44px] items-center gap-2 px-3 py-2 font-headline text-[11px] font-bold tracking-[0.06em] shadow-pixel-sm ${
            transforms.bgRemovalEnabled
              ? "bg-tertiary-container text-on-surface"
              : "bg-surface-elevated text-on-surface-muted"
          }`}
        >
          <Image
            src="/icons/pixel/spark.svg"
            alt=""
            width={16}
            height={16}
            className="h-4 w-4 shrink-0"
          />
          <span>{bgRemovalLabel}</span>
        </button>

        {cameraCount > 1 && !isDemoCamera ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={onSwitchCamera}
            className="btn-arcade inline-flex min-h-[44px] items-center gap-2 bg-surface-elevated px-3 py-2 font-headline text-[11px] font-bold tracking-[0.06em] text-on-surface shadow-pixel-sm"
          >
            <Image
              src="/icons/pixel/swap.svg"
              alt=""
              width={16}
              height={16}
              className="h-4 w-4 shrink-0"
            />
            <span>GANTI KAMERA</span>
          </button>
        ) : null}

        {capturedCount > 0 ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={onRetakeAll}
            className="btn-arcade inline-flex min-h-[44px] items-center gap-2 bg-surface-elevated px-3 py-2 font-headline text-[11px] font-bold tracking-[0.06em] text-on-surface shadow-pixel-pink"
          >
            <Image
              src="/icons/pixel/retake.svg"
              alt=""
              width={16}
              height={16}
              className="h-4 w-4 shrink-0"
            />
            <span>ULANGI SEMUA</span>
          </button>
        ) : null}
      </div>

      {/* Baris 2: Slider Zoom + Tombol Aksi Utama (Shutter / Lanjut Langkah 3) */}
      <div className="flex flex-col gap-3 border-t-2 border-dashed border-border-subtle pt-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex min-h-[44px] flex-1 items-center gap-3 border-2 border-border-strong bg-surface px-3 py-2">
          <span className="shrink-0 font-headline text-[11px] font-bold tracking-[0.06em] text-on-surface">
            ZOOM
          </span>
          <input
            type="range"
            min={1}
            max={1.6}
            step={0.05}
            disabled={isBusy}
            value={transforms.scale}
            onChange={(event) => onScaleChange(Number(event.target.value))}
            aria-label="Atur pembesaran kamera"
            className="h-2 w-full cursor-pointer accent-primary"
          />
          <span className="w-11 shrink-0 text-right font-mono text-xs font-bold text-on-surface tabular-nums">
            {transforms.scale.toFixed(2)}×
          </span>
        </label>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {isComplete ? (
            <PixelButton
              variant="primary"
              onClick={onContinueToBackground}
              className="w-full sm:w-auto"
            >
              <span>Lanjut Atur Background →</span>
            </PixelButton>
          ) : (
            <PixelButton
              variant="accent"
              disabled={isBusy}
              onClick={onStartCapture}
              className="w-full sm:w-auto"
            >
              <Image
                src="/icons/pixel/camera.svg"
                alt=""
                width={18}
                height={18}
                className="h-[18px] w-[18px] shrink-0"
              />
              <span>
                {isBusy
                  ? `MEREKAM POSE ${Math.min(capturedCount + 1, totalPoses)}/${totalPoses}...`
                  : capturedCount === 0
                    ? `MULAI FOTO (${totalPoses} POSE • 5s)`
                    : `LANJUT POSE ${capturedCount + 1}/${totalPoses}`}
              </span>
            </PixelButton>
          )}
        </div>
      </div>
    </div>
  );
}
