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
 * Satu sumber kebenaran progres tanpa label duplikat, tinggi >= 44px, font >= 12px.
 */
export function BoothStepper({
  activeStep,
  className = "",
}: BoothStepperProps) {
  const activeStepMeta =
    BOOTH_STEPS.find((item) => item.step === activeStep) ?? BOOTH_STEPS[0]!;

  return (
    <nav
      aria-label="Tahapan sesi photobooth"
      className={`border-2 border-border-strong bg-surface-elevated p-2 shadow-pixel-sm sm:p-3 ${className}`}
    >
      {/* Mobile compact 1-row stepper */}
      <div className="flex w-full items-center justify-between gap-2 sm:hidden">
        <span
          aria-current="step"
          className="inline-flex min-h-11 min-w-0 items-center border-2 border-border-strong bg-secondary px-3 py-2 font-headline text-xs font-bold tracking-[0.04em] text-on-secondary shadow-pixel-sm"
        >
          <span className="truncate">{activeStepMeta.label}</span>
        </span>

        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-1" aria-hidden="true">
            {BOOTH_STEPS.map((item) => {
              const isActive = item.step === activeStep;
              const isCompleted = item.step < activeStep;
              return (
                <span
                  key={item.step}
                  className={`h-3 w-3 border-2 border-border-strong ${
                    isActive
                      ? "bg-secondary"
                      : isCompleted
                        ? "bg-tertiary"
                        : "bg-surface-tinted"
                  }`}
                />
              );
            })}
          </div>
          <span className="font-mono text-xs font-semibold text-on-surface-muted tabular-nums">
            {activeStep}/4
          </span>
        </div>
      </div>

      {/* Tablet & Desktop full 4-step stepper */}
      <ol className="hidden sm:flex sm:flex-wrap sm:items-center sm:gap-2">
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
            <li key={item.step} className="flex items-center gap-2">
              <span
                aria-current={isActive ? "step" : undefined}
                className={`relative inline-flex min-h-11 items-center px-3 py-2 font-headline text-xs font-bold tracking-[0.04em] ${stepClasses}`}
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
                  className="font-mono text-xs font-semibold text-on-surface-muted"
                >
                  →
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
