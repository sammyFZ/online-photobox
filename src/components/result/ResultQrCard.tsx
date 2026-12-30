"use client";

import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelModal } from "@/components/ui/PixelModal";

export interface ResultQrModalProps {
  open: boolean;
  onClose: () => void;
  /** URL utama (atau shortUrl) yang dikodekan ke dalam QR Code */
  url: string;
  /** Kode atau ID pendek untuk nama file QR saat diunduh */
  fileLabel: string;
  onCopyLink?: () => void;
  copiedLink?: boolean;
}

/**
 * Modal QR Code 16-bit (`QR_BAGIKAN.EXE`) untuk dipindai langsung dari HP.
 * - Dihasilkan 100% client-side lewat `qrcode` (`#2A121F` di atas `#FFFFFF`).
 * - Menjaga panggung utama `/s/[id]` tetap lega tanpa kotak QR raksasa permanen.
 */
export function ResultQrModal({
  open,
  onClose,
  url,
  fileLabel,
  onCopyLink,
  copiedLink = false,
}: ResultQrModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    let active = true;

    async function generateQr() {
      try {
        const dataUrl = await QRCode.toDataURL(url, {
          width: 280,
          margin: 2,
          color: {
            dark: "#2A121F",
            light: "#FFFFFF",
          },
          errorCorrectionLevel: "M",
        });
        if (active) {
          setQrDataUrl(dataUrl);
        }
      } catch (err) {
        console.warn("[DuoSnap] Gagal membuat QR Code:", err);
        if (active) {
          setQrDataUrl(null);
        }
      }
    }

    void generateQr();
    return () => {
      active = false;
    };
  }, [url]);

  const qrFilename = `duosnap-qr-${fileLabel.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 12) || "share"}.png`;

  return (
    <PixelModal open={open} title="QR_BAGIKAN.EXE" onClose={onClose}>
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="max-w-sm text-xs leading-relaxed font-medium text-on-surface-muted">
          Arahkan kamera HP temanmu ke QR ini untuk langsung membuka dan
          mengunduh Strip PNG serta Dual-GIF.
        </p>

        <div className="flex h-60 w-60 items-center justify-center border-2 border-border-strong bg-surface-elevated p-3 shadow-pixel-md sm:h-64 sm:w-64">
          {qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrDataUrl}
              alt="QR Code tautan hasil foto DuoSnap"
              className="h-full w-full object-contain"
              style={{ imageRendering: "pixelated" }}
            />
          ) : (
            <span className="font-mono text-xs font-bold text-on-surface-muted">
              MEMBUAT QR...
            </span>
          )}
        </div>

        <p className="max-w-sm break-all border-2 border-dashed border-border-subtle bg-surface px-3 py-1.5 font-mono text-[11px] font-semibold text-on-surface">
          {url}
        </p>

        <div className="flex w-full flex-col gap-2 sm:flex-row">
          {qrDataUrl ? (
            <a
              href={qrDataUrl}
              download={qrFilename}
              className="btn-arcade inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 bg-primary px-4 py-2 font-headline text-xs font-bold text-on-primary shadow-pixel-md"
            >
              <Image
                src="/icons/pixel/download.svg"
                alt=""
                width={16}
                height={16}
                aria-hidden="true"
                className="h-4 w-4 shrink-0 brightness-0 invert"
              />
              <span>Unduh QR PNG</span>
            </a>
          ) : null}

          {onCopyLink ? (
            <PixelButton
              variant="secondary"
              fullWidth
              onClick={onCopyLink}
              className="sm:flex-1"
            >
              <Image
                src={
                  copiedLink ? "/icons/pixel/check.svg" : "/icons/pixel/copy.svg"
                }
                alt=""
                width={16}
                height={16}
                aria-hidden="true"
                className="h-4 w-4 shrink-0"
              />
              <span>{copiedLink ? "Tersalin!" : "Salin Link"}</span>
            </PixelButton>
          ) : (
            <PixelButton
              variant="secondary"
              fullWidth
              onClick={onClose}
              className="sm:flex-1"
            >
              Tutup
            </PixelButton>
          )}
        </div>
      </div>
    </PixelModal>
  );
}
