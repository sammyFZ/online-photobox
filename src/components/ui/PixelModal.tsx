"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, type ReactNode } from "react";
import {
  TRANSITION_OVERLAY_ENTER,
  TRANSITION_OVERLAY_EXIT,
} from "@/lib/motion/presets";
import { PixelWindow } from "./PixelWindow";

export interface PixelModalProps {
  open: boolean;
  title: string;
  liveLed?: boolean;
  hideCloseButton?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Dialog modal retro 16-bit tanpa backdrop-blur (mematuhi Anti-Slop DESIGN.md).
 * Menggunakan AnimatePresence untuk transisi enter/exit asimetris & interruptible.
 */
export function PixelModal({
  open,
  title,
  liveLed = false,
  hideCloseButton = false,
  onClose,
  children,
}: PixelModalProps) {
  useEffect(() => {
    if (!open || hideCloseButton) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, hideCloseButton, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="pixel-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.16 } }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/65 p-4"
          onClick={hideCloseButton ? undefined : onClose}
          role="presentation"
        >
          <motion.div
            key="pixel-modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: TRANSITION_OVERLAY_ENTER,
            }}
            exit={{
              opacity: 0,
              scale: 0.97,
              y: 6,
              transition: TRANSITION_OVERLAY_EXIT,
            }}
            style={{ transformOrigin: "center" }}
            className="w-full max-w-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <PixelWindow
              title={title}
              liveLed={liveLed}
              showCursor
              rightSlot={
                hideCloseButton ? (
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 border-2 border-border-strong bg-secondary"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Tutup dialog"
                    className="inline-flex h-7 min-w-[28px] cursor-pointer items-center justify-center border-2 border-border-strong bg-surface-elevated px-1.5 font-headline text-xs font-bold text-on-surface hover:bg-surface-tinted"
                  >
                    ×
                  </button>
                )
              }
              bodyClassName="bg-surface-elevated p-5 sm:p-6"
            >
              {children}
            </PixelWindow>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
