"use client";

import { useEffect, type ReactNode } from "react";
import { PixelWindow } from "./PixelWindow";

export interface PixelModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Dialog modal retro 16-bit tanpa backdrop-blur (mematuhi Anti-Slop DESIGN.md).
 * Mendukung penutupan via tombol Escape dan klik area overlay.
 */
export function PixelModal({
  open,
  title,
  onClose,
  children,
}: PixelModalProps) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/65 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="animate-pixel-modal w-full max-w-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <PixelWindow
          title={title}
          rightSlot={
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="inline-flex h-7 min-w-[28px] cursor-pointer items-center justify-center border-2 border-border-strong bg-surface-elevated px-1.5 font-headline text-xs font-bold text-on-surface hover:bg-surface-tinted"
            >
              ×
            </button>
          }
          bodyClassName="bg-surface-elevated p-5 sm:p-6"
        >
          {children}
        </PixelWindow>
      </div>
    </div>
  );
}
