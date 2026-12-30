"use client";

import Image from "next/image";
import QRCode from "qrcode";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { EASE_OUT } from "@/lib/motion/presets";

export interface DuoWaitingOverlayProps {
  roomCode: string;
  inviteUrl: string;
  onCopyCode: () => void;
  onCopyLink: () => void;
  copiedField: "code" | "link" | null;
}

/**
 * Kartu Waiting Room di slot kanan `KAMERA_DUO.EXE` ketika baru 1 peserta (`1/2`)
 * menunggu teman bergabung. Dilengkapi kode `#SNAP-XXXX`, tombol salin cepat, & mini QR undangan.
 */
export function DuoWaitingOverlay({
  roomCode,
  inviteUrl,
  onCopyCode,
  onCopyLink,
  copiedField,
}: DuoWaitingOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!inviteUrl) return;
    let active = true;

    async function generateInviteQr() {
      try {
        const url = await QRCode.toDataURL(inviteUrl, {
          width: 180,
          margin: 2,
          color: { dark: "#2A121F", light: "#FFFFFF" },
          errorCorrectionLevel: "M",
        });
        if (active) setQrDataUrl(url);
      } catch {
        if (active) setQrDataUrl(null);
      }
    }

    void generateInviteQr();
    return () => {
      active = false;
    };
  }, [inviteUrl]);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-surface-tinted p-2 pb-9 text-center sm:gap-3 sm:p-4">
      <span className="inline-flex items-center gap-1 border-2 border-border-strong bg-secondary px-1.5 py-0.5 font-headline text-[8px] font-bold tracking-[0.05em] text-on-secondary sm:gap-1.5 sm:px-2 sm:text-[10px]">
        <Image
          src="/icons/pixel/users-duo.svg"
          alt=""
          width={12}
          height={12}
          aria-hidden="true"
          className="hidden h-3 w-3 shrink-0 sm:inline-block"
        />
        <span>MENUNGGU (1/2)</span>
      </span>

      <div className="space-y-0.5">
        <p className="hidden font-mono text-[10px] font-semibold text-on-surface-muted sm:block">
          KODE ROOM UNDANGAN
        </p>
        <p className="whitespace-nowrap font-headline text-xs font-bold tracking-[0.06em] text-primary sm:text-xl sm:tracking-[0.08em]">
          #{roomCode}
        </p>
      </div>

      {/* Mini QR Code agar teman tinggal scan pakai kamera HP */}
      <div className="hidden h-24 w-24 items-center justify-center border-2 border-border-strong bg-surface-elevated p-1 shadow-pixel-sm sm:flex">
        {qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrDataUrl}
            alt={`QR Code undangan room ${roomCode}`}
            className="h-full w-full object-contain"
            style={{ imageRendering: "pixelated" }}
          />
        ) : (
          <span className="font-mono text-[9px] font-bold text-on-surface-muted">
            QR...
          </span>
        )}
      </div>

      <div className="flex w-full max-w-[220px] flex-col gap-1.5 sm:flex-row">
        <button
          type="button"
          onClick={onCopyCode}
          className="btn-arcade hidden min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 bg-surface-elevated px-2.5 py-1.5 font-headline text-[9px] font-bold tracking-[0.05em] text-on-surface shadow-pixel-sm sm:inline-flex sm:text-[10px]"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={copiedField === "code" ? "ok" : "cp"}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.85 }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
              className="inline-flex"
            >
              <Image
                src={
                  copiedField === "code"
                    ? "/icons/pixel/check.svg"
                    : "/icons/pixel/copy.svg"
                }
                alt=""
                width={13}
                height={13}
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0"
              />
            </motion.span>
          </AnimatePresence>
          <span>{copiedField === "code" ? "Disalin!" : "Salin Kode"}</span>
        </button>

        <button
          type="button"
          onClick={onCopyLink}
          className="btn-arcade inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 bg-secondary px-2 py-1.5 font-headline text-[9px] font-bold tracking-[0.04em] text-on-secondary shadow-pixel-sm sm:px-2.5 sm:text-[10px]"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={copiedField === "link" ? "ok" : "cp"}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.85 }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
              className="inline-flex"
            >
              <Image
                src={
                  copiedField === "link"
                    ? "/icons/pixel/check.svg"
                    : "/icons/pixel/spark.svg"
                }
                alt=""
                width={13}
                height={13}
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0"
              />
            </motion.span>
          </AnimatePresence>
          <span>{copiedField === "link" ? "Disalin!" : "Salin Link"}</span>
        </button>
      </div>
    </div>
  );
}
