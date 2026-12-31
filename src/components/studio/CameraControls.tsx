"use client";

import Image from "next/image";
import type { BoothTransforms, CaptureStatus } from "@/stores/useBoothStore";
import { PixelButton } from "@/components/ui/PixelButton";

export interface CameraControlsProps {
  transforms: BoothTransforms;
  captureStatus: CaptureStatus;
  capturedCount: number;
  totalPoses: number;
  /** Indeks pose terakhir (0-based) yang masih boleh diulang, atau null jika belum ada / terkunci */
  lastCapturedPoseIndex: number | null;
  cameraCount: number;
  isDemoCamera: boolean;
  onToggleMirror: () => void;
  onScaleChange: (scale: number) => void;
  onSwitchCamera: () => void;
  onStartCapture: () => void;
  onRetakeLastPose: () => void;
  onContinueToBackground: () => void;
}

/**
 * Toolbar kontrol studio kamera 16-bit (responsif mobile 375px & desktop 1440px).
 * - Setiap klik capture hanya merekam **1 pose**.
 * - Retake hanya tersedia untuk **pose terakhir** sebelum lanjut ke pose berikutnya.
 */
export function CameraControls({
  transforms,
  captureStatus,
  capturedCount,
  totalPoses,
  lastCapturedPoseIndex,
  cameraCount,
  isDemoCamera,
  onToggleMirror,
  onScaleChange,
  onSwitchCamera,
  onStartCapture,
  onRetakeLastPose,
  onContinueToBackground,
}: CameraControlsProps) {
  const isBusy =
    captureStatus === "countdown" ||
    captureStatus === "capturing" ||
    captureStatus === "processing";
  const isComplete = capturedCount >= totalPoses;
  const canRetakeLast = lastCapturedPoseIndex !== null && !isBusy;

  return (
    <div className="space-y-3">
      {/* Baris 1: Toggle Mirror, Ganti Kamera, & Ulangi Pose Terakhir */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <button
          type="button"
          disabled={isBusy}
          onClick={onToggleMirror}
          aria-pressed={transforms.mirror}
          className={`btn-arcade inline-flex min-h-11 items-center justify-center gap-2 px-3 py-2 font-headline text-xs font-bold tracking-[0.04em] shadow-pixel-sm ${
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

        {cameraCount > 1 && !isDemoCamera ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={onSwitchCamera}
            className="btn-arcade inline-flex min-h-11 items-center justify-center gap-2 bg-surface-elevated px-3 py-2 font-headline text-xs font-bold tracking-[0.04em] text-on-surface shadow-pixel-sm"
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

        {canRetakeLast ? (
          <button
            type="button"
            onClick={onRetakeLastPose}
            className="btn-arcade col-span-2 inline-flex min-h-11 items-center justify-center gap-2 bg-surface-elevated px-3 py-2 font-headline text-xs font-bold tracking-[0.04em] text-on-surface shadow-pixel-pink sm:col-span-1"
          >
            <Image
              src="/icons/pixel/retake.svg"
              alt=""
              width={16}
              height={16}
              className="h-4 w-4 shrink-0"
            />
            <span>ULANGI POSE #{lastCapturedPoseIndex + 1}</span>
          </button>
        ) : null}
      </div>

      {/* Baris 2: Slider Zoom + Tombol Aksi Utama (1 Pose / Lanjut Langkah 3) */}
      <div className="flex flex-col gap-3 border-t-2 border-dashed border-border-subtle pt-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex min-h-11 flex-1 items-center gap-3 border-2 border-border-strong bg-surface px-3 py-2">
          <span className="shrink-0 font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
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
              disabled={isBusy}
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
                    ? `AMBIL POSE 1/${totalPoses} (5s)`
                    : `LANJUT POSE ${capturedCount + 1}/${totalPoses} (5s)`}
              </span>
            </PixelButton>
          )}
        </div>
      </div>
    </div>
  );
}
