"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelModal } from "@/components/ui/PixelModal";
import { EASE_OUT } from "@/lib/motion/presets";

/* ============================================================================
 * 1. IZIN_KAMERA.EXE — Modal Izin Kamera (Figma 13:1505 Modal 1)
 * ========================================================================== */

export type CameraPermissionMode = "prompt" | "requesting" | "denied";

export interface CameraPermissionModalProps {
  open: boolean;
  mode: CameraPermissionMode;
  errorMessage: string | null;
  onRequestCamera: () => void;
  onUseDemoCamera: () => void;
  onClose: () => void;
}

export function CameraPermissionModal({
  open,
  mode,
  errorMessage,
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
                  : "PERSIAPAN STUDIO SOLO"}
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
 * 3. MEMPROSES_HASIL.EXE — Progress Render, Retry Upload & Local Export Preview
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
