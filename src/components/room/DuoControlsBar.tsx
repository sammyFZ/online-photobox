"use client";

import Image from "next/image";
import { PixelButton } from "@/components/ui/PixelButton";
import type {
  BoothRole,
  BoothTransforms,
  CaptureStatus,
} from "@/stores/useBoothStore";

export interface DuoControlsBarProps {
  role: BoothRole;
  transforms: BoothTransforms;
  captureStatus: CaptureStatus;
  capturedCount: number;
  totalPoses: number;
  /** Indeks pose terakhir (0-based) yang masih boleh diulang (khusus Host) */
  lastCapturedPoseIndex: number | null;
  cameraCount: number;
  isDemoCamera: boolean;
  peerConnected: boolean;
  onToggleMirror: () => void;
  onScaleChange: (scale: number) => void;
  onSwitchCamera: () => void;
  onSwapPositions: () => void;
  onStartCapture: () => void;
  onRetakeLastPose: () => void;
  onContinueToBackground: () => void;
}

/**
 * Toolbar kontrol Langkah 2 khusus Mode Duo (`/room/[code]`).
 * - Host & Guest: `MIRROR`, `GANTI KAMERA`, & slider `ZOOM` (disinkronkan via `PARTICIPANT_TRANSFORM`).
 * - Host only: `TUKAR POSISI (⇄)`, `ULANGI POSE #X` (hanya pose terakhir), dan tombol Capture 1 Pose / Lanjut Latar.
 * - Guest: indikator jelas bahwa Host mengendalikan jepretan.
 */
export function DuoControlsBar({
  role,
  transforms,
  captureStatus,
  capturedCount,
  totalPoses,
  lastCapturedPoseIndex,
  cameraCount,
  isDemoCamera,
  peerConnected,
  onToggleMirror,
  onScaleChange,
  onSwitchCamera,
  onSwapPositions,
  onStartCapture,
  onRetakeLastPose,
  onContinueToBackground,
}: DuoControlsBarProps) {
  const isHost = role === "host";
  const isBusy =
    captureStatus === "countdown" ||
    captureStatus === "capturing" ||
    captureStatus === "processing";
  const isComplete = capturedCount >= totalPoses;
  const canRetakeLast = isHost && lastCapturedPoseIndex !== null && !isBusy;

  return (
    <div className="space-y-3">
      {/* Baris 1: Kontrol Kamera Pribadi + Tukar Posisi & Ulangi (Host) */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <button
          type="button"
          disabled={isBusy}
          onClick={onToggleMirror}
          aria-pressed={transforms.mirror}
          className={`btn-arcade inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 px-3 py-2 font-headline text-xs font-bold tracking-[0.04em] shadow-pixel-sm disabled:opacity-50 ${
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
            aria-hidden="true"
            className="h-4 w-4 shrink-0"
          />
          <span>MIRROR: {transforms.mirror ? "ON" : "OFF"}</span>
        </button>

        {isHost ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={onSwapPositions}
            aria-pressed={transforms.swapPositions}
            className={`btn-arcade inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 px-3 py-2 font-headline text-xs font-bold tracking-[0.04em] shadow-pixel-sm disabled:opacity-50 ${
              transforms.swapPositions
                ? "bg-tertiary-container text-on-surface"
                : "bg-surface-elevated text-on-surface"
            }`}
          >
            <Image
              src="/icons/pixel/swap.svg"
              alt=""
              width={16}
              height={16}
              aria-hidden="true"
              className="h-4 w-4 shrink-0"
            />
            <span>TUKAR POSISI</span>
          </button>
        ) : null}

        {cameraCount > 1 && !isDemoCamera ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={onSwitchCamera}
            className={`btn-arcade inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 bg-surface-elevated px-3 py-2 font-headline text-xs font-bold tracking-[0.04em] text-on-surface shadow-pixel-sm disabled:opacity-50 ${
              isHost ? "col-span-2 sm:col-span-1" : ""
            }`}
          >
            <Image
              src="/icons/pixel/camera.svg"
              alt=""
              width={16}
              height={16}
              aria-hidden="true"
              className="h-4 w-4 shrink-0"
            />
            <span>GANTI KAMERA</span>
          </button>
        ) : null}

        {canRetakeLast ? (
          <button
            type="button"
            onClick={onRetakeLastPose}
            className="btn-arcade col-span-2 inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 bg-surface-elevated px-3 py-2 font-headline text-xs font-bold tracking-[0.04em] text-on-surface shadow-pixel-pink sm:col-span-1"
          >
            <Image
              src="/icons/pixel/retake.svg"
              alt=""
              width={16}
              height={16}
              aria-hidden="true"
              className="h-4 w-4 shrink-0"
            />
            <span>ULANGI POSE #{lastCapturedPoseIndex + 1}</span>
          </button>
        ) : null}
      </div>

      {/* Baris 2: Slider Zoom + Tombol Aksi Utama Host / Status Tamu */}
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

        {isHost ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {isComplete ? (
              <PixelButton
                variant="primary"
                disabled={isBusy}
                onClick={onContinueToBackground}
                className="w-full sm:w-auto"
              >
                Lanjut Atur Background →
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
                  width={16}
                  height={16}
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0"
                />
                <span>
                  {isBusy
                    ? "Merekam Pose..."
                    : capturedCount === 0
                      ? `Ambil Pose 1/${totalPoses} (5s)`
                      : `Lanjut Pose ${capturedCount + 1}/${totalPoses} (5s)`}
                </span>
              </PixelButton>
            )}
          </div>
        ) : (
          <div className="flex min-h-11 items-center justify-center gap-2 border-2 border-border-strong bg-surface-tinted px-4 py-2 text-center">
            <Image
              src="/icons/pixel/camera.svg"
              alt=""
              width={16}
              height={16}
              aria-hidden="true"
              className="h-4 w-4 shrink-0"
            />
            <span className="font-headline text-xs font-bold tracking-[0.05em] text-on-surface sm:text-xs">
              {isBusy
                ? "BERSIAP! HOST SEDANG MENJEPRET..."
                : peerConnected
                  ? "HOST MENGENDALIKAN JEPRETAN"
                  : "MENUNGGU HOST TERSAMBUNG..."}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
