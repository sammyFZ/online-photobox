"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import type { GridCols, GridRows } from "@/lib/canvas/grid-layout";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelModal } from "@/components/ui/PixelModal";
import { EASE_OUT, SPRING_PLAYFUL } from "@/lib/motion/presets";

/* ============================================================================
 * 1. IZIN_KAMERA.EXE — Modal Izin Kamera (Figma 13:1505 Modal 1)
 * ========================================================================== */

export type CameraPermissionMode = "prompt" | "requesting" | "denied";

export interface CameraPermissionModalProps {
  open: boolean;
  mode: CameraPermissionMode;
  errorMessage: string | null;
  studioLabel?: string;
  onRequestCamera: () => void;
  onUseDemoCamera: () => void;
  onClose: () => void;
}

export function CameraPermissionModal({
  open,
  mode,
  errorMessage,
  studioLabel = "PERSIAPAN STUDIO SOLO",
  onRequestCamera,
  onUseDemoCamera,
  onClose,
}: CameraPermissionModalProps) {
  const isDenied = mode === "denied";
  const isRequesting = mode === "requesting";

  return (
    <PixelModal
      open={open}
      title="IZIN_KAMERA.EXE"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center border-2 border-border-strong shadow-pixel-sm ${
              isDenied ? "bg-error-container" : "bg-secondary"
            }`}
          >
            <Image
              src={isDenied ? "/icons/pixel/alert.svg" : "/icons/pixel/camera.svg"}
              alt=""
              width={24}
              height={24}
              className="h-6 w-6"
            />
          </div>
          <div className="space-y-1">
            <span
              className={`inline-block border-2 px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] ${
                isDenied
                  ? "border-error bg-error-container text-error"
                  : "border-border-strong bg-tertiary-container text-on-surface"
              }`}
            >
              {isDenied
                ? "AKSES KAMERA DIPERLUKAN"
                : isRequesting
                  ? "MENUNGGU PERSETUJUAN BROWSER"
                  : studioLabel}
            </span>
            <h2 className="font-headline text-base leading-snug font-bold text-on-surface sm:text-lg">
              {isDenied
                ? "AKTIFKAN IZIN KAMERA DI BROWSER"
                : "NYALAKAN KAMERA UNTUK MULAI FOTO"}
            </h2>
          </div>
        </div>

        {isRequesting ? (
          <div className="border-2 border-border-strong bg-secondary px-3.5 py-3 text-xs leading-relaxed text-on-secondary shadow-pixel-sm">
            <p className="font-headline text-[11px] font-bold tracking-[0.05em]">
              KLIK &ldquo;ALLOW / IZINKAN&rdquo; DI POP-UP BROWSER
            </p>
            <p className="mt-1">
              Pop-up keamanan bawaan browser akan muncul di pojok kiri atas
              layar. Pilih <strong>Allow</strong> agar kamera langsung aktif di
              studio.
            </p>
          </div>
        ) : isDenied ? (
          <>
            <p className="text-sm leading-relaxed text-on-surface-muted">
              {errorMessage ??
                "DuoSnap membutuhkan akses kamera browser agar kamu bisa mengambil foto strip & Dual-GIF langsung dari perangkat ini."}
            </p>

            <ol className="space-y-2 border-2 border-border-strong bg-surface p-3.5 text-xs leading-relaxed text-on-surface">
              <li className="flex items-start gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center border border-border-strong bg-secondary font-mono text-[11px] font-bold">
                  1
                </span>
                <span>
                  Klik ikon gembok / kamera di sebelah kiri kolom alamat browser
                  (Chrome, Safari, atau Edge).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center border border-border-strong bg-secondary font-mono text-[11px] font-bold">
                  2
                </span>
                <span>
                  Ubah izin <strong>Kamera</strong> menjadi{" "}
                  <strong>Izinkan (Allow)</strong>, lalu klik tombol coba lagi di
                  bawah.
                </span>
              </li>
            </ol>
          </>
        ) : (
          <div className="space-y-2.5">
            <p className="text-sm leading-relaxed text-on-surface-muted">
              Kamera hanya diproses langsung di perangkatmu untuk jepretan strip
              dan AI hapus latar — tidak pernah direkam sebelum kamu menekan
              tombol foto.
            </p>
            <div className="flex items-center gap-2 border-2 border-border-strong bg-surface px-3 py-2 text-xs text-on-surface">
              <Image
                src="/icons/pixel/lock.svg"
                alt=""
                width={16}
                height={16}
                className="h-4 w-4 shrink-0"
              />
              <span>
                Setelah klik tombol di bawah, pilih <strong>Allow</strong> pada
                pop-up izin browser.
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <PixelButton
            variant="primary"
            fullWidth
            loading={isRequesting}
            onClick={onRequestCamera}
          >
            {isRequesting
              ? "Menunggu Izin Browser..."
              : isDenied
                ? "Coba Akses Kamera Lagi"
                : "Izinkan & Nyalakan Kamera →"}
          </PixelButton>
          <PixelButton
            variant="secondary"
            fullWidth
            disabled={isRequesting}
            onClick={onUseDemoCamera}
          >
            Pakai Mode Demo Kamera
          </PixelButton>
        </div>

        <p className="text-center font-mono text-[11px] text-on-surface-muted">
          Tidak punya webcam saat ini? <strong>Mode Demo Kamera</strong>{" "}
          memungkinkan kamu mencoba penuh alur foto, latar AI, hingga ekspor
          Dual-GIF.
        </p>
      </div>
    </PixelModal>
  );
}

/* ============================================================================
 * 2. KONFIRMASI_KELUAR.EXE — Modal Konfirmasi Keluar (Figma 13:1505 Modal 2)
 * ========================================================================== */

export interface ExitConfirmModalProps {
  open: boolean;
  capturedCount: number;
  onCancel: () => void;
  onConfirmExit: () => void;
}

export function ExitConfirmModal({
  open,
  capturedCount,
  onCancel,
  onConfirmExit,
}: ExitConfirmModalProps) {
  return (
    <PixelModal
      open={open}
      title="KONFIRMASI_KELUAR.EXE"
      onClose={onCancel}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-border-strong bg-error-container shadow-pixel-sm">
            <Image
              src="/icons/pixel/alert.svg"
              alt=""
              width={24}
              height={24}
              className="h-6 w-6"
            />
          </div>
          <div className="space-y-1">
            <span className="inline-block border-2 border-error bg-error-container px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-error">
              POSE BELUM DISIMPAN
            </span>
            <h2 className="font-headline text-base leading-snug font-bold text-on-surface sm:text-lg">
              YAKIN INGIN KELUAR DARI STUDIO?
            </h2>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-on-surface-muted">
          Kamu sudah mengambil{" "}
          <strong className="text-on-surface">{capturedCount} pose</strong> yang
          masih tersimpan sementara di memori perangkat. Jika keluar sekarang,
          seluruh jepretan dan klip GIF yang belum disimpan akan dihapus otomatis.
        </p>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <PixelButton variant="secondary" onClick={onCancel}>
            Batal, Lanjut Sesi
          </PixelButton>
          <PixelButton variant="danger" onClick={onConfirmExit}>
            Ya, Keluar & Bersihkan
          </PixelButton>
        </div>
      </div>
    </PixelModal>
  );
}

/* ============================================================================
 * 3. HAPUS_LATAR_AI.EXE — Cut-Scene Scanner 16-Bit Batch AI HD (Langkah 2 -> 3)
 * ========================================================================== */

export interface BgRemovalProgressModalProps {
  open: boolean;
  gridCols: GridCols;
  gridRows: GridRows;
  /** Thumbnail URL tiap pose — otomatis berubah live dari foto asli ke cutout bersih */
  thumbnailUrls: Readonly<Record<number, string>>;
  /** Indeks pose (0-based) yang sudah selesai dihapus latarnya */
  cleanedPoseIndices: readonly number[];
  /** Indeks pose (0-based) yang sedang di-scan saat ini */
  activePoseIndex: number;
  percent: number;
  statusText: string;
  onSkip: () => void;
}

export function BgRemovalProgressModal({
  open,
  gridCols,
  gridRows,
  thumbnailUrls,
  cleanedPoseIndices,
  activePoseIndex,
  percent,
  statusText,
  onSkip,
}: BgRemovalProgressModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const totalPoses = gridCols * gridRows;
  const segments = 12;
  const clampedPercent = Math.max(0, Math.min(100, percent));
  const filledSegments = Math.round((clampedPercent / 100) * segments);
  const allDone = cleanedPoseIndices.length >= totalPoses;

  return (
    <PixelModal
      open={open}
      title="HAPUS_LATAR_AI.EXE"
      liveLed={!allDone}
      onClose={onSkip}
    >
      <div className="space-y-4">
        {/* Header Cut-Scene */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <span className="inline-block border-2 border-border-strong bg-secondary px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-on-secondary">
              {allDone ? "SELESAI • CUTOUT SIAP" : "AI HD • ISNET FP16"}
            </span>
            <h2 className="font-headline text-base leading-snug font-bold text-on-surface sm:text-lg">
              {allDone
                ? "LATAR BERHASIL DIBERSIHKAN!"
                : "MEMINDAI & MEMBERSIHKAN LATAR"}
            </h2>
          </div>
          <span className="shrink-0 border-2 border-border-strong bg-secondary px-2.5 py-1 font-mono text-sm font-bold text-on-secondary tabular-nums shadow-pixel-sm">
            {Math.round(clampedPercent)}%
          </span>
        </div>

        {/* Mini Grid Scanner Stage: foto user live berubah menjadi cutout bersih */}
        <div
          className="mx-auto w-full max-w-[320px] border-2 border-border-strong bg-surface p-2.5 shadow-pixel-sm"
          style={{
            backgroundImage:
              "linear-gradient(45deg, #FFE4EE 25%, transparent 25%), linear-gradient(-45deg, #FFE4EE 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #FFE4EE 75%), linear-gradient(-45deg, transparent 75%, #FFE4EE 75%)",
            backgroundSize: "16px 16px",
            backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
          }}
        >
          <div
            className="grid gap-2"
            style={{
              gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: totalPoses }, (_, idx) => {
              const thumbUrl = thumbnailUrls[idx];
              const isCleaned = cleanedPoseIndices.includes(idx);
              const isScanning = !isCleaned && idx === activePoseIndex;

              return (
                <motion.div
                  key={idx}
                  initial={false}
                  animate={
                    isCleaned && !prefersReducedMotion
                      ? { scale: [1, 1.05, 1] }
                      : { scale: 1 }
                  }
                  transition={SPRING_PLAYFUL}
                  className={`relative aspect-[4/3] w-full overflow-hidden border-2 bg-surface-elevated ${
                    isScanning
                      ? "border-primary shadow-[0_0_0_2px_#FFE066]"
                      : isCleaned
                        ? "border-tertiary"
                        : "border-border-strong opacity-60"
                  }`}
                >
                  {thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbUrl}
                      alt={`Pose ${idx + 1}`}
                      className={`h-full w-full object-cover transition-opacity duration-200 ${
                        isCleaned ? "opacity-100" : isScanning ? "opacity-95" : "opacity-65"
                      }`}
                    />
                  ) : null}

                  {/* 16-bit Pixel Scanner Beam menyapu atas-bawah pada pose aktif */}
                  {isScanning && !prefersReducedMotion ? (
                    <motion.div
                      aria-hidden="true"
                      initial={{ top: "0%" }}
                      animate={{ top: ["0%", "92%", "0%"] }}
                      transition={{
                        duration: 1.5,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      className="pointer-events-none absolute inset-x-0 z-10 flex flex-col"
                    >
                      <span className="h-1 w-full bg-primary shadow-[0_2px_0_#2A121F]" />
                      <span className="h-2 w-full bg-secondary/55" />
                    </motion.div>
                  ) : null}

                  {/* Micro shutter flash saat pose berubah menjadi bersih */}
                  {isCleaned && !prefersReducedMotion ? (
                    <motion.span
                      key={`cleaned-flash-${idx}`}
                      aria-hidden="true"
                      initial={{ opacity: 0.75 }}
                      animate={{ opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE_OUT }}
                      className="pointer-events-none absolute inset-0 bg-surface-elevated"
                    />
                  ) : null}

                  {/* Badge Status Sudut */}
                  <span
                    className={`absolute bottom-1 left-1 z-20 border border-border-strong px-1.5 py-0.5 font-headline text-[9px] font-bold tracking-[0.05em] ${
                      isCleaned
                        ? "bg-tertiary-container text-on-surface"
                        : isScanning
                          ? "bg-secondary text-on-secondary"
                          : "bg-surface-elevated text-on-surface-muted"
                    }`}
                  >
                    {isCleaned
                      ? "✓ CLEAN"
                      : isScanning
                        ? `SCAN #${idx + 1}`
                        : `ANTRI #${idx + 1}`}
                  </span>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Status Text + Segmented Pixel Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-headline text-[11px] font-bold tracking-[0.04em] text-on-surface">
              {statusText}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-on-surface-muted">
              {cleanedPoseIndices.length}/{totalPoses} selesai
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={Math.round(clampedPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progres penghapusan latar AI HD"
            className="grid grid-cols-12 gap-1 border-2 border-border-strong bg-surface p-1.5 shadow-pixel-sm"
          >
            {Array.from({ length: segments }, (_, index) => {
              const filled = index < filledSegments;
              return (
                <motion.span
                  key={index}
                  initial={false}
                  animate={{
                    opacity: filled ? 1 : 0.22,
                    scaleY: filled ? 1 : 0.72,
                  }}
                  transition={{ duration: 0.14, ease: EASE_OUT }}
                  className={`h-4 border border-border-strong ${
                    filled ? "bg-tertiary" : "bg-surface-tinted"
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Footer + Tombol Lewati Instan */}
        <div className="flex flex-col gap-2.5 border-t-2 border-dashed border-border-subtle pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] leading-relaxed text-on-surface-muted">
            Diproses di Web Worker agar layar tetap lancar & aman di perangkatmu.
          </p>
          {!allDone ? (
            <PixelButton
              variant="secondary"
              size="sm"
              className="shrink-0"
              onClick={onSkip}
            >
              Lewati (Pakai Foto Asli)
            </PixelButton>
          ) : null}
        </div>
      </div>
    </PixelModal>
  );
}

/* ============================================================================
 * 4. MEMPROSES_HASIL.EXE — Progress Render, Retry Upload & Local Export Preview
 * ========================================================================== */

export type RenderStage =
  | "idle"
  | "compositing"
  | "encoding_gif"
  | "uploading"
  | "error"
  | "local_ready";

export interface LocalExportResult {
  stripUrl: string;
  highlightGifUrl: string;
  liveStripGifUrl: string;
  highlightDurationMs: number;
  liveStripDurationMs: number;
  stripBytes: number;
  highlightBytes: number;
  liveStripBytes: number;
  reasonMessage: string;
}

export interface RenderProgressModalProps {
  open: boolean;
  stage: RenderStage;
  percent: number;
  stageLabel: string;
  errorMessage: string | null;
  localExport: LocalExportResult | null;
  onRetryUpload: () => void;
  onClose: () => void;
}

function formatKb(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function RenderProgressModal({
  open,
  stage,
  percent,
  stageLabel,
  errorMessage,
  localExport,
  onRetryUpload,
  onClose,
}: RenderProgressModalProps) {
  const canDismiss = stage === "error" || stage === "local_ready";
  const segments = 12;
  const filledSegments = Math.round((Math.max(0, Math.min(100, percent)) / 100) * segments);

  const isActivelyProcessing =
    stage === "compositing" ||
    stage === "encoding_gif" ||
    stage === "uploading";

  return (
    <PixelModal
      open={open}
      title={
        stage === "local_ready"
          ? "HASIL_LOKAL_SIAP.EXE"
          : stage === "error"
            ? "GAGAL_SIMPAN.EXE"
            : "MEMPROSES_HASIL.EXE"
      }
      liveLed={isActivelyProcessing}
      hideCloseButton={!canDismiss}
      onClose={canDismiss ? onClose : () => {}}
    >
      {stage === "local_ready" && localExport ? (
        <div className="space-y-4">
          <div className="border-2 border-border-strong bg-tertiary-container px-3.5 py-2.5 text-xs leading-relaxed text-on-surface">
            <p className="font-headline text-[11px] font-bold tracking-[0.06em]">
              RENDER STRIP PNG & DUAL-GIF BERHASIL 100%!
            </p>
            <p className="mt-1 text-on-surface-muted">
              {localExport.reasonMessage}
            </p>
          </div>

          {/* Pratinjau 3 hasil nyata (Strip PNG, Highlight GIF, Live-Strip GIF) */}
          <div className="grid grid-cols-3 gap-2">
            <div className="border-2 border-border-strong bg-surface p-1.5 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={localExport.stripUrl}
                alt="Pratinjau Strip PNG"
                className="mx-auto h-28 w-full object-contain bg-surface-tinted"
              />
              <p className="mt-1.5 font-headline text-[10px] font-bold text-on-surface">
                STRIP PNG
              </p>
              <p className="font-mono text-[10px] text-on-surface-muted">
                {formatKb(localExport.stripBytes)}
              </p>
            </div>

            <div className="border-2 border-border-strong bg-surface p-1.5 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={localExport.highlightGifUrl}
                alt="Pratinjau Highlight GIF"
                className="mx-auto h-28 w-full object-contain bg-surface-tinted"
              />
              <p className="mt-1.5 font-headline text-[10px] font-bold text-on-surface">
                HIGHLIGHT GIF
              </p>
              <p className="font-mono text-[10px] text-on-surface-muted">
                {(localExport.highlightDurationMs / 1000).toFixed(1)}s •{" "}
                {formatKb(localExport.highlightBytes)}
              </p>
            </div>

            <div className="border-2 border-border-strong bg-surface p-1.5 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={localExport.liveStripGifUrl}
                alt="Pratinjau Live-Strip GIF"
                className="mx-auto h-28 w-full object-contain bg-surface-tinted"
              />
              <p className="mt-1.5 font-headline text-[10px] font-bold text-on-surface">
                LIVE-STRIP GIF
              </p>
              <p className="font-mono text-[10px] text-on-surface-muted">
                {(localExport.liveStripDurationMs / 1000).toFixed(1)}s •{" "}
                {formatKb(localExport.liveStripBytes)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <a
              href={localExport.stripUrl}
              download="duosnap-strip.png"
              className="btn-arcade inline-flex min-h-[44px] items-center justify-center gap-1.5 bg-primary px-3 py-2 font-headline text-[11px] font-bold text-on-primary shadow-pixel-sm"
            >
              <Image
                src="/icons/pixel/download.svg"
                alt=""
                width={14}
                height={14}
                className="h-3.5 w-3.5"
              />
              <span>STRIP.PNG</span>
            </a>
            <a
              href={localExport.highlightGifUrl}
              download="duosnap-highlight.gif"
              className="btn-arcade inline-flex min-h-[44px] items-center justify-center gap-1.5 bg-secondary px-3 py-2 font-headline text-[11px] font-bold text-on-secondary shadow-pixel-sm"
            >
              <Image
                src="/icons/pixel/gif-play.svg"
                alt=""
                width={14}
                height={14}
                className="h-3.5 w-3.5"
              />
              <span>HIGHLIGHT.GIF</span>
            </a>
            <a
              href={localExport.liveStripGifUrl}
              download="duosnap-live-strip.gif"
              className="btn-arcade inline-flex min-h-[44px] items-center justify-center gap-1.5 bg-surface-elevated px-3 py-2 font-headline text-[11px] font-bold text-on-surface shadow-pixel-pink"
            >
              <Image
                src="/icons/pixel/gif-play.svg"
                alt=""
                width={14}
                height={14}
                className="h-3.5 w-3.5"
              />
              <span>LIVE-STRIP.GIF</span>
            </a>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <PixelButton variant="secondary" size="sm" onClick={onClose}>
              ← Kembali Edit Latar
            </PixelButton>
            <PixelButton variant="accent" size="sm" onClick={onRetryUpload}>
              Coba Unggah Cloud Lagi
            </PixelButton>
          </div>
        </div>
      ) : stage === "error" ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-border-strong bg-error-container shadow-pixel-sm">
              <Image
                src="/icons/pixel/alert.svg"
                alt=""
                width={24}
                height={24}
                className="h-6 w-6"
              />
            </div>
            <div className="space-y-1">
              <h3 className="font-headline text-sm font-bold text-on-surface">
                UNGGAH HASIL TERGANGGU
              </h3>
              <p className="text-xs leading-relaxed text-on-surface-muted">
                {errorMessage ??
                  "Koneksi terputus saat mengunggah hasil ke penyimpanan. Pose kamu masih aman di memori perangkat."}
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <PixelButton variant="secondary" onClick={onClose}>
              Kembali ke Atur Latar
            </PixelButton>
            <PixelButton variant="primary" onClick={onRetryUpload}>
              Coba Simpan Ulang
            </PixelButton>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
              {stageLabel}
            </span>
            <span className="border-2 border-border-strong bg-secondary px-2 py-0.5 font-mono text-xs font-bold text-on-secondary tabular-nums">
              {Math.round(percent)}%
            </span>
          </div>

          {/* 16-bit Segmented Pixel Progress Bar */}
          <div
            role="progressbar"
            aria-valuenow={Math.round(percent)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progres pemrosesan strip dan Dual-GIF"
            className="grid grid-cols-12 gap-1 border-2 border-border-strong bg-surface p-1.5 shadow-pixel-sm"
          >
            {Array.from({ length: segments }, (_, index) => {
              const filled = index < filledSegments;
              return (
                <motion.span
                  key={index}
                  initial={false}
                  animate={{
                    opacity: filled ? 1 : 0.2,
                    scaleY: filled ? 1 : 0.72,
                  }}
                  transition={{ duration: 0.14, ease: EASE_OUT }}
                  className={`h-5 border border-border-strong ${
                    filled ? "bg-primary" : "bg-surface-tinted"
                  }`}
                />
              );
            })}
          </div>

          {/* Checklist 3 tahap render */}
          <ul className="space-y-1.5 font-mono text-xs text-on-surface-muted">
            <li
              className={
                percent >= 25 ? "font-bold text-on-surface" : ""
              }
            >
              {percent >= 25 ? "[✓]" : "[…]"} 1. Komposisi Strip PNG & Lapisan Bingkai
            </li>
            <li
              className={
                percent >= 78 ? "font-bold text-on-surface" : ""
              }
            >
              {percent >= 78 ? "[✓]" : "[…]"} 2. Encode Highlight & Live-Strip GIF (Web Worker ≤ 5s)
            </li>
            <li
              className={
                percent >= 100 ? "font-bold text-on-surface" : ""
              }
            >
              {percent >= 100 ? "[✓]" : "[…]"} 3. Unggah Langsung ke Supabase Storage (Retensi 7 Hari)
            </li>
          </ul>
        </div>
      )}
    </PixelModal>
  );
}
