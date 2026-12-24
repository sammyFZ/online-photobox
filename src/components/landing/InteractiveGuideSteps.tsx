"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { PixelButton } from "@/components/ui/PixelButton";
import {
  EASE_OUT,
  SPRING_SCROLL_REVEAL,
  SPRING_SNAPPY,
} from "@/lib/motion/presets";

const STEP_WAVE_DELAYS = [0, 0.07, 0.13, 0.18] as const;

const GUIDE_STEPS = [
  {
    num: "01",
    badgeBg: "bg-secondary",
    title: "Pilih Mode & Frame",
    tip: "Tips: Coba 36 kombinasi grid 1×1 sampai 2×3 sebelum bikin kode room #SNAP-XXXX!",
    bullets: [
      "Pilih mode Solo atau bareng teman jarak jauh (Duo).",
      "Tentukan grid (1×1–2×3) dan gaya bingkai favoritmu.",
      "Salin link undangan atau kode room untuk temanmu.",
    ],
  },
  {
    num: "02",
    badgeBg: "bg-primary-container",
    title: "Siapkan Kamera",
    tip: "Tips: Nyalakan AI Hapus Background supaya nanti kamu bebas ganti 10+ latar setelah foto!",
    bullets: [
      "Izinkan akses kamera saat diminta oleh browser HP atau laptop.",
      "Pastikan pencahayaan cukup terang agar wajah terlihat jelas.",
      "Atur posisi, zoom, atau mirror hingga pas di frame.",
    ],
  },
  {
    num: "03",
    badgeBg: "bg-tertiary-container",
    title: "Hitungan & Pose",
    tip: "Tips: Timer sesi berjalan 05:00 dan tiap pose memberi jeda countdown 5 detik serempak!",
    bullets: [
      "Tekan Mulai Foto saat semua sudah siap berpose.",
      "Ikuti hitungan mundur 5-4-3-2-1 di tiap kotak grid.",
      "Kurang puas? Kamu bisa langsung retake sebelum disimpan.",
    ],
  },
  {
    num: "04",
    badgeBg: "bg-secondary",
    title: "Simpan & Bagikan",
    tip: "Tips: Setelah pilih latar di Langkah 3, kamu langsung dapat 1 PNG Strip + 2 GIF (≤ 5 detik)!",
    bullets: [
      "Unduh Photo Strip (PNG) dan 2 GIF ke perangkatmu.",
      "Bagikan ke teman lewat link galeri atau QR Code.",
      "Simpan hasilnya sebelum masa aktif 7 hari berakhir.",
    ],
  },
] as const;

/**
 * Panduan 4 langkah interaktif dengan rel progres pixel & tips kontekstual.
 * Klik atau pilih langkah 01-04 untuk melihat sorotan detail tanpa animasi berlebihan.
 */
export function InteractiveGuideSteps() {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeStep = GUIDE_STEPS[activeIndex] ?? GUIDE_STEPS[0];
  const progressScale = (activeIndex + 1) / GUIDE_STEPS.length;

  return (
    <div className="flex flex-col gap-6">
      {/* Desktop Pixel Progress Rail */}
      <div className="hidden items-center gap-3 lg:flex" aria-hidden="true">
        <span className="font-mono text-xs font-semibold tracking-[0.06em] text-on-surface-muted">
          PROGRES PANDUAN
        </span>
        <div className="relative h-3 flex-1 border-2 border-border-strong bg-surface">
          <motion.div
            animate={{ scaleX: progressScale }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            style={{ transformOrigin: "left center" }}
            className="h-full w-full bg-primary"
          />
        </div>
        <span className="font-mono text-xs font-semibold tracking-[0.06em] text-primary">
          0{activeIndex + 1} / 04
        </span>
      </div>

      {/* 4 Step Interactive Cards dengan Scroll-Entrance Wave */}
      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {GUIDE_STEPS.map((step, index) => {
          const isActive = index === activeIndex;
          return (
            <motion.li
              key={step.num}
              initial={{ opacity: 0, y: 28, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                ...SPRING_SCROLL_REVEAL,
                delay: STEP_WAVE_DELAYS[index] ?? 0,
              }}
            >
              <button
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveIndex(index)}
                className={`relative flex h-full w-full cursor-pointer flex-col gap-3 border-2 p-4 text-left transition-colors duration-150 ${
                  isActive
                    ? "border-border-strong bg-surface-tinted shadow-pixel-md"
                    : "border-border-subtle bg-surface hover:border-border-strong"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`relative flex h-11 w-11 shrink-0 items-center justify-center border-2 border-border-strong font-headline text-[20px] text-on-surface shadow-pixel-sm ${step.badgeBg}`}
                  >
                    {step.num}
                  </span>

                  {isActive ? (
                    <motion.span
                      layoutId="guide-step-active-pill"
                      transition={SPRING_SNAPPY}
                      className="border-2 border-border-strong bg-secondary px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-on-secondary"
                    >
                      DIPILIH
                    </motion.span>
                  ) : (
                    <span className="font-mono text-xs font-semibold text-on-surface-muted">
                      STEP {step.num}
                    </span>
                  )}
                </div>

                <h3 className="font-headline text-[18px] leading-[1.25] text-on-surface">
                  {step.title}
                </h3>

                <ul className="space-y-1.5">
                  {step.bullets.map((bullet, bulletIdx) => (
                    <li
                      key={bulletIdx}
                      className="flex items-start gap-1.5 text-sm leading-relaxed font-medium text-on-surface-muted"
                    >
                      <span
                        aria-hidden="true"
                        className="pt-0.5 font-headline text-xs font-bold text-primary"
                      >
                        ›
                      </span>
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </button>
            </motion.li>
          );
        })}
      </ol>

      {/* Contextual Arcade Tip Bar */}
      <div className="flex flex-col items-start justify-between gap-4 border-2 border-border-strong bg-surface p-4 shadow-pixel-sm sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.p
              key={activeStep.num}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="text-sm font-medium text-on-surface"
            >
              <span className="mr-2 inline-block border border-border-strong bg-secondary px-1.5 py-0.5 font-headline text-[11px] font-bold tracking-[0.06em] text-on-secondary">
                STEP {activeStep.num}
              </span>
              {activeStep.tip}
            </motion.p>
          </AnimatePresence>
        </div>

        <PixelButton
          href="/create"
          variant="primary"
          size="sm"
          className="w-full shrink-0 sm:w-auto"
        >
          Mulai Sekarang →
        </PixelButton>
      </div>
    </div>
  );
}
