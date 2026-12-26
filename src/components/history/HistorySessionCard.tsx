"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { FrameMiniThumbnail } from "@/components/studio/StripPreview";
import { useToast } from "@/components/ui/ToastProvider";
import type { HistorySessionItem } from "@/lib/api/types";
import {
  formatSessionCardTitle,
  formatSessionHeaderLabel,
  formatShortDateId,
  getExpiryBadgeMeta,
} from "@/lib/history/formatters";
import { EASE_OUT, TRANSITION_UI } from "@/lib/motion/presets";

export interface HistorySessionCardProps {
  session: HistorySessionItem;
  onRequestDelete: (session: HistorySessionItem) => void;
}

/**
 * Kartu riwayat sesi 7 hari (sinkron dengan Figma `13:1770`).
 * Menampilkan header kode+mode, badge sisa hari berkode warna, pratinjau strip,
 * aksi Buka Hasil, Salin Tautan (dengan feedback ✓ instan), dan Hapus.
 */
export function HistorySessionCard({
  session,
  onRequestDelete,
}: HistorySessionCardProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const headerLabel = formatSessionHeaderLabel({
    id: session.id,
    roomCode: session.roomCode,
    mode: session.mode,
  });
  const expiryMeta = getExpiryBadgeMeta(session.remainingDays);
  const cardTitle = formatSessionCardTitle(
    session.frameStyle,
    session.gridCols,
    session.gridRows,
  );
  const formattedDate = formatShortDateId(session.createdAt);

  async function handleCopyLink() {
    const urlToCopy = session.shortUrl ?? session.shareUrl;
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      toast({
        variant: "success",
        title: "TAUTAN HASIL DISALIN",
        description: `Link ${headerLabel} siap dibagikan ke temanmu.`,
      });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({
        variant: "warning",
        title: "SALIN OTOMATIS GAGAL",
        description: `Buka halaman hasil lalu salin URL secara manual.`,
      });
    }
  }

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, y: 8 }}
      transition={TRANSITION_UI}
      className="pixel-card-lift flex flex-col border-2 border-border-strong bg-surface-elevated shadow-pixel-md"
    >
      {/* Top Window Chrome Bar */}
      <header className="flex min-h-[38px] items-center justify-between gap-2 border-b-2 border-border-strong bg-surface-chrome px-3.5 py-1.5">
        <span className="truncate font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
          {headerLabel}
        </span>
        <span
          className={`shrink-0 px-1.5 py-0.5 font-headline text-[11px] font-bold tracking-[0.06em] ${expiryMeta.className}`}
        >
          {expiryMeta.label}
        </span>
      </header>

      {/* Strip Thumbnail Preview Area */}
      <Link
        href={`/s/${session.id}`}
        className="bg-pixel-checker group flex h-[244px] items-center justify-center p-4"
      >
        {!imgFailed && session.thumbnailUrl ? (
          <div className="relative flex h-[212px] w-[212px] items-center justify-center overflow-hidden border-2 border-border-strong bg-surface-elevated p-1.5 shadow-pixel-sm transition-transform duration-150 group-hover:-translate-y-0.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={session.thumbnailUrl}
              alt={`Pratinjau ${cardTitle} (${headerLabel})`}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-contain"
            />
          </div>
        ) : (
          <div className="flex w-[168px] flex-col items-center gap-2">
            <FrameMiniThumbnail
              gridCols={session.gridCols}
              gridRows={session.gridRows}
              frameStyle={session.frameStyle}
              showWatermark
              className="w-full shadow-pixel-sm"
            />
          </div>
        )}
      </Link>

      {/* Bottom Info & Action Row */}
      <div className="flex flex-1 flex-col justify-between gap-4 border-t-2 border-border-strong bg-surface-elevated p-4">
        <div className="space-y-1">
          <h2 className="font-headline text-[18px] leading-[1.25] text-on-surface">
            {cardTitle}
          </h2>
          <p
            className={`text-xs font-medium ${
              expiryMeta.tone === "urgent"
                ? "font-semibold text-error"
                : "text-on-surface-muted"
            }`}
          >
            Diambil {formattedDate} • {expiryMeta.subtitleSuffix}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/s/${session.id}`}
            className="btn-arcade inline-flex min-h-[44px] flex-1 items-center justify-center bg-secondary px-3 py-2 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary shadow-pixel-sm"
          >
            Buka Hasil →
          </Link>

          <button
            type="button"
            onClick={handleCopyLink}
            aria-label={`Salin tautan hasil ${headerLabel}`}
            className={`btn-arcade inline-flex min-h-[44px] min-w-[78px] items-center justify-center gap-1 px-2.5 py-2 font-headline text-xs font-bold tracking-[0.06em] ${
              copied
                ? "bg-tertiary-container text-on-surface"
                : "bg-surface-elevated text-on-surface"
            }`}
          >
            <AnimatePresence mode="wait">
              {copied ? (
                <motion.span
                  key="copied-label"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.14, ease: EASE_OUT }}
                >
                  ✓ Salin
                </motion.span>
              ) : (
                <motion.span
                  key="copy-label"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.14, ease: EASE_OUT }}
                >
                  Salin
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          <button
            type="button"
            onClick={() => onRequestDelete(session)}
            aria-label={`Hapus sesi ${headerLabel}`}
            title="Hapus sesi ini"
            className="btn-arcade inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center bg-surface px-2 hover:bg-error-container"
          >
            <Image
              src="/icons/pixel/trash.svg"
              alt=""
              width={18}
              height={18}
              className="h-[18px] w-[18px]"
            />
          </button>
        </div>
      </div>
    </motion.article>
  );
}
