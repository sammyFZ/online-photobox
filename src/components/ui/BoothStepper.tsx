"use client";

import { motion } from "motion/react";
import { SPRING_SNAPPY } from "@/lib/motion/presets";
import type { BoothStep } from "@/stores/useBoothStore";

const BOOTH_STEPS: readonly { step: BoothStep; label: string }[] = [
  { step: 1, label: "1. PILIH FRAME" },
  { step: 2, label: "2. SESI FOTO" },
  { step: 3, label: "3. ATUR LATAR" },
  { step: 4, label: "4. HASIL" },
] as const;

export interface BoothStepperProps {
  activeStep: BoothStep;
  className?: string;
}

/**
 * Indikator 4 langkah baku DuoSnap (`1. PILIH FRAME` -> `4. HASIL`).
 * Mengikuti desain Figma `13:782`: langkah aktif memakai aksen kuning `#FFE066`
 * dengan transisi geser `layoutId` antar langkah.
 */
export function BoothStepper({
  activeStep,
  className = "",
}: BoothStepperProps) {
  return (
    <nav
      aria-label="Tahapan sesi photobooth"
      className={`flex flex-wrap items-center justify-between gap-2 border-2 border-border-strong bg-surface-elevated p-2.5 shadow-pixel-sm ${className}`}
    >
      <ol className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {BOOTH_STEPS.map((item, idx) => {
          const isActive = item.step === activeStep;
          const isCompleted = item.step < activeStep;

          let stepClasses =
            "border-2 border-border-subtle bg-surface text-on-surface-muted";
          if (isActive) {
            stepClasses =
              "border-2 border-border-strong text-on-secondary shadow-pixel-sm";
          } else if (isCompleted) {
            stepClasses =
              "border-2 border-border-strong bg-tertiary-container text-on-surface";
          }

          return (
            <li key={item.step} className="flex items-center gap-1.5 sm:gap-2">
              <span
                aria-current={isActive ? "step" : undefined}
                className={`relative inline-flex min-h-[32px] items-center px-2.5 py-1 font-headline text-xs font-bold tracking-[0.06em] ${stepClasses}`}
              >
                {isActive ? (
                  <motion.span
                    layoutId="booth-stepper-active"
                    transition={SPRING_SNAPPY}
                    aria-hidden="true"
                    className="absolute inset-0 bg-secondary"
                  />
                ) : null}
                <span className="relative z-10">
                  {isCompleted ? `✓ ${item.label}` : item.label}
                </span>
              </span>
              {idx < BOOTH_STEPS.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="font-mono text-xs font-bold text-on-surface-muted"
                >
                  →
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>

      <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
        LANGKAH {activeStep} DARI 4
      </span>
    </nav>
  );
}
