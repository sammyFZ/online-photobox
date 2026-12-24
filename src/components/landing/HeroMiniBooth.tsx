"use client";

import Image from "next/image";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { PixelWindow } from "@/components/ui/PixelWindow";
import { getFrameSwatchStyle } from "@/lib/canvas/frame-catalog";
import { getFrameStyleById, type FrameStyleId } from "@/lib/canvas/frame-styles";
import {
  EASE_OUT,
  SPRING_PLAYFUL,
  SPRING_SNAPPY,
  SPRING_TILT,
  TRANSITION_UI,
} from "@/lib/motion/presets";

const HERO_POSES = [
  {
    src: "/images/demo/pose-1.png",
    alt: "Pose 1: Dua sahabat berpose peace sign di latar pink kotak-kotak",
  },
  {
    src: "/images/demo/pose-2.png",
    alt: "Pose 2: Dua sahabat membuat gestur hati bersama",
  },
  {
    src: "/images/demo/pose-3.png",
    alt: "Pose 3: Dua sahabat memakai kacamata retro pink",
  },
  {
    src: "/images/demo/pose-4.png",
    alt: "Pose 4: Dua sahabat tertawa lepas bersama",
  },
] as const;

const HERO_FRAME_SWATCHES: readonly {
  id: FrameStyleId;
  label: string;
  swatchHex: string;
}[] = [
  { id: "classic-pink", label: "Classic Pink", swatchHex: "#FF9EC4" },
  { id: "y2k-checkered", label: "Y2K Check", swatchHex: "#FFD1E3" },
  { id: "arcade-gold", label: "Arcade Gold", swatchHex: "#FFE066" },
  { id: "mint-soda", label: "Mint Soda", swatchHex: "#B9F6D8" },
] as const;

/**
 * Interactive Mini-Photobooth di sisi kanan Hero (`DUOSNAP_PREVIEW.EXE`).
 * Pengguna bisa langsung ganti bingkai, memicu simulasi shutter demo (`3-2-1 -> FLASH!`),
 * dan merasakan efek 3D pixel tilt halus saat mengarahkan kursor di desktop.
 */
export function HeroMiniBooth() {
  const prefersReducedMotion = useReducedMotion();
  const [frameStyle, setFrameStyle] = useState<FrameStyleId>("classic-pink");
  const [poseOffset, setPoseOffset] = useState(0);
  const [stripCount, setStripCount] = useState(1);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashing, setFlashing] = useState(false);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Mouse-reactive subtle 3D tilt (desktop fine pointer only)
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, SPRING_TILT);
  const rotateY = useSpring(rawRotateY, SPRING_TILT);

  const clearTimers = useCallback(() => {
    for (const timer of timersRef.current) {
      clearTimeout(timer);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (prefersReducedMotion || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const normX = (event.clientX - rect.left) / rect.width - 0.5;
    const normY = (event.clientY - rect.top) / rect.height - 0.5;
    rawRotateY.set(normX * 7);
    rawRotateX.set(-normY * 6);
  }

  function handlePointerLeave() {
    rawRotateX.set(0);
    rawRotateY.set(0);
  }

  function handleSnapDemo() {
    clearTimers();
    setFlashing(false);

    if (prefersReducedMotion) {
      setPoseOffset((prev) => (prev + 1) % HERO_POSES.length);
      setStripCount((prev) => prev + 1);
      return;
    }

    setCountdown(3);
    const t1 = setTimeout(() => setCountdown(2), 280);
    const t2 = setTimeout(() => setCountdown(1), 560);
    const t3 = setTimeout(() => {
      setCountdown(null);
      setFlashing(true);
      setPoseOffset((prev) => (prev + 1) % HERO_POSES.length);
      setStripCount((prev) => prev + 1);
    }, 840);
    const t4 = setTimeout(() => {
      setFlashing(false);
    }, 1160);

    timersRef.current = [t1, t2, t3, t4];
  }

  const activeFrameMeta = getFrameStyleById(frameStyle);
  const activeFrameLabel =
    HERO_FRAME_SWATCHES.find((item) => item.id === frameStyle)?.label ??
    activeFrameMeta.name;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4, delay: 0.08, ease: EASE_OUT }}
      style={{ perspective: 960 }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="w-full"
    >
      <motion.div
        style={prefersReducedMotion ? undefined : { rotateX, rotateY }}
        className="bg-pixel-checker relative border-2 border-border-strong p-4 sm:p-5"
      >
        <PixelWindow
          title="DUOSNAP_PREVIEW.EXE"
          liveLed
          showCursor
          rightSlot={
            <span className="border border-border-strong bg-surface-elevated px-2 py-0.5 font-mono text-[11px] font-semibold tracking-[0.06em] text-on-surface">
              STRIP #{String(stripCount).padStart(2, "0")}
            </span>
          }
          bodyClassName="bg-surface-tinted p-3.5 sm:p-4"
        >
          <div className="flex flex-col items-center gap-3.5">
            {/* Top HUD Bar */}
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 border-2 border-border-strong bg-tertiary-container px-2.5 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                <Image
                  src="/icons/pixel/status-dot.svg"
                  alt=""
                  width={12}
                  height={12}
                  className="animate-arcade-led h-3 w-3 shrink-0"
                />
                LIVE • DUO 2/2
              </span>

              <button
                type="button"
                onClick={handleSnapDemo}
                className="btn-arcade inline-flex min-h-[36px] items-center gap-1.5 bg-secondary px-3 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary shadow-pixel-sm"
              >
                <Image
                  src="/icons/pixel/camera.svg"
                  alt=""
                  width={14}
                  height={14}
                  className="h-3.5 w-3.5 shrink-0"
                />
                <span>{countdown ? `POSE ${countdown}...` : "SNAP DEMO"}</span>
              </button>
            </div>

            {/* Interactive Developing Strip */}
            <motion.div
              key={`${stripCount}-${frameStyle}`}
              initial={
                prefersReducedMotion
                  ? { opacity: 0.75 }
                  : { opacity: 0.85, y: -12, scale: 0.97 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={SPRING_PLAYFUL}
              style={getFrameSwatchStyle(frameStyle)}
              className="relative w-full border-2 border-border-strong p-3 shadow-pixel-md"
            >
              <div className="relative">
                <div className="grid grid-cols-2 gap-1.5">
                  {Array.from({ length: 4 }, (_, index) => {
                    const photo =
                      HERO_POSES[(index + poseOffset) % HERO_POSES.length] ??
                      HERO_POSES[0];
                    return (
                      <div
                        key={index}
                        className="relative aspect-[4/3] w-full overflow-hidden border-2 border-border-strong bg-surface-elevated"
                      >
                        <Image
                          src={photo.src}
                          alt={photo.alt}
                          width={320}
                          height={240}
                          priority={index < 2}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Interactive Mini Countdown Overlay */}
                <AnimatePresence>
                  {countdown !== null ? (
                    <motion.div
                      key={countdown}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.06 }}
                      transition={{ duration: 0.16, ease: EASE_OUT }}
                      aria-live="polite"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center bg-on-surface/35"
                    >
                      <span
                        className="font-headline text-[64px] leading-none font-bold text-secondary"
                        style={{
                          WebkitTextStroke: "3px #2A121F",
                          textShadow: "5px 5px 0px #D41E6C",
                        }}
                      >
                        {countdown}
                      </span>
                    </motion.div>
                  ) : null}
                </AnimatePresence>

                {/* Crisp Camera Shutter Flash */}
                <AnimatePresence>
                  {flashing ? (
                    <motion.div
                      initial={{ opacity: 0.95 }}
                      animate={{ opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE_OUT }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-surface-elevated"
                    />
                  ) : null}
                </AnimatePresence>
              </div>

              <div
                style={{
                  backgroundColor: activeFrameMeta.footerBg,
                  color: activeFrameMeta.footerTextColor,
                }}
                className="mt-2 flex items-center justify-between gap-2 border-2 border-border-strong px-2.5 py-1.5"
              >
                <span className="truncate font-headline text-[11px] font-bold tracking-[0.06em]">
                  {activeFrameLabel.toUpperCase()} • 21.12.2026
                </span>
                <span className="shrink-0 font-headline text-[11px] font-bold tracking-[0.06em] opacity-90">
                  2×2 GRID
                </span>
              </div>
            </motion.div>

            {/* Quick Frame Swatch Toy Bar */}
            <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-border-subtle pt-2.5">
              <span className="font-headline text-[11px] font-bold tracking-[0.06em] text-on-surface-muted">
                COBA BINGKAI:
              </span>
              <div
                role="group"
                aria-label="Coba bingkai langsung di hero"
                className="flex flex-wrap items-center gap-1.5"
              >
                {HERO_FRAME_SWATCHES.map((swatch) => {
                  const isActive = swatch.id === frameStyle;
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setFrameStyle(swatch.id)}
                      className="relative inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 border-2 border-border-strong bg-surface-elevated px-2 py-1 font-headline text-[11px] font-bold tracking-[0.05em] text-on-surface"
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="hero-frame-active-bg"
                          transition={SPRING_SNAPPY}
                          aria-hidden="true"
                          className="absolute inset-0 bg-primary-container"
                        />
                      ) : null}
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: swatch.swatchHex }}
                        className="relative z-10 h-3 w-3 shrink-0 border border-border-strong"
                      />
                      <span className="relative z-10 hidden sm:inline">
                        {swatch.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </PixelWindow>
      </motion.div>
    </motion.div>
  );
}

/**
 * Wrapper koreografi 1 gelombang singkat (< 460ms total) untuk kolom kiri Hero.
 * Non-seragam: Lead (badge+headline) muncul serentak, Support (copy) & CTA menyusul cepat.
 */
export function HeroIntroMotion({
  badge,
  heading,
  description,
  actions,
  joinForm,
}: {
  badge: React.ReactNode;
  heading: React.ReactNode;
  description: React.ReactNode;
  actions: React.ReactNode;
  joinForm: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-5 lg:col-span-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: EASE_OUT }}
        className="flex flex-col items-start gap-4"
      >
        {badge}
        {heading}
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, delay: 0.055, ease: EASE_OUT }}
      >
        {description}
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...TRANSITION_UI, duration: 0.3, delay: 0.1 }}
        className="flex w-full flex-col gap-5"
      >
        {actions}
        {joinForm}
      </motion.div>
    </div>
  );
}
