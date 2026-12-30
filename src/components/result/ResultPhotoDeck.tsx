"use client";

import Image from "next/image";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type PanInfo,
} from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EASE_OUT, SPRING_SNAPPY, SPRING_TILT } from "@/lib/motion/presets";
import type { ResultMediaFormat } from "@/lib/share/session-share";

export interface PhotoDeckItem {
  id: ResultMediaFormat;
  label: string;
  shortLabel: string;
  badge: string;
  caption: string;
  url: string;
}

export interface ResultPhotoDeckProps {
  items: readonly PhotoDeckItem[];
  activeFormat: ResultMediaFormat;
  onChangeFormat: (format: ResultMediaFormat) => void;
  onInspectActive: () => void;
  gridLabel: string;
  frameName: string;
}

const DECK_ORDER: readonly ResultMediaFormat[] = [
  "strip",
  "highlightGif",
  "liveStripGif",
];

/**
 * Menghitung posisi slot relatif (-1 = kiri, 0 = depan, +1 = kanan)
 * terhadap kartu yang sedang aktif sehingga ketiga kartu selalu tersusun simetris.
 */
function getRelativeSlot(
  itemIndex: number,
  activeIndex: number,
  total: number,
): -1 | 0 | 1 {
  const diff = (itemIndex - activeIndex + total) % total;
  if (diff === 0) return 0;
  if (diff === 1) return 1;
  return -1;
}

/**
 * Center Stage & Interactive 3-Card Photo Deck (Opsi B).
 * - Printer Slot 16-bit di atas panggung: kartu aktif keluar mulus dari slot saat halaman dibuka.
 * - 2 format lain mengintip simetris di kiri/kanan: klik, swipe (HP), atau tombol panah keyboard untuk menukar ke depan.
 * - Desktop (`pointer: fine`): 3D tilt spring halus mengikuti kursor (otomatis nonaktif di `prefers-reduced-motion`).
 */
export function ResultPhotoDeck({
  items,
  activeFormat,
  onChangeFormat,
  onInspectActive,
  gridLabel,
  frameName,
}: ResultPhotoDeckProps) {
  const prefersReducedMotion = useReducedMotion();
  const [isFinePointer, setIsFinePointer] = useState(false);
  const [isWideStage, setIsWideStage] = useState(true);
  const [hoveredSide, setHoveredSide] = useState<ResultMediaFormat | null>(null);
  const justDraggedRef = useRef(false);

  // Motion values untuk 3D tilt halus pada kartu aktif di desktop
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const tiltRotateY = useSpring(
    useTransform(pointerX, [-0.5, 0.5], [-5.5, 5.5]),
    SPRING_TILT,
  );
  const tiltRotateX = useSpring(
    useTransform(pointerY, [-0.5, 0.5], [4.5, -4.5]),
    SPRING_TILT,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const fineMq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const wideMq = window.matchMedia("(min-width: 640px)");

    const syncMedia = () => {
      setIsFinePointer(fineMq.matches);
      setIsWideStage(wideMq.matches);
    };
    syncMedia();

    fineMq.addEventListener("change", syncMedia);
    wideMq.addEventListener("change", syncMedia);
    return () => {
      fineMq.removeEventListener("change", syncMedia);
      wideMq.removeEventListener("change", syncMedia);
    };
  }, []);

  const activeIndex = Math.max(
    0,
    DECK_ORDER.indexOf(activeFormat),
  );

  const stepDeck = useCallback(
    (delta: 1 | -1) => {
      const nextIndex = (activeIndex + delta + DECK_ORDER.length) % DECK_ORDER.length;
      const nextFormat = DECK_ORDER[nextIndex];
      if (nextFormat) {
        onChangeFormat(nextFormat);
      }
    },
    [activeIndex, onChangeFormat],
  );

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isFinePointer || prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(nx);
    pointerY.set(ny);
  }

  function handlePointerLeave() {
    pointerX.set(0);
    pointerY.set(0);
  }

  function handleDragStart() {
    justDraggedRef.current = true;
  }

  function handleDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    // Momentum / swipe threshold (Emil Kowalski gesture rule)
    if (info.offset.x <= -42 || info.velocity.x <= -220) {
      stepDeck(1);
    } else if (info.offset.x >= 42 || info.velocity.x >= 220) {
      stepDeck(-1);
    }
    window.setTimeout(() => {
      justDraggedRef.current = false;
    }, 140);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      stepDeck(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepDeck(-1);
    }
  }

  // Offset fan responsif: lebar di desktop, rapat aman di mobile 375px
  const fanX = isWideStage ? 186 : 74;
  const fanRotate = isWideStage ? 6.5 : 4.5;
  const fanScale = isWideStage ? 0.85 : 0.8;

  return (
    <section
      aria-label="Panggung pratinjau hasil cetak dan Dual-GIF"
      className="mx-auto w-full max-w-4xl"
    >
      {/* Printer Dispenser Bezel (Anchor statis — kartu cetak keluar dari celah ini) */}
      <div className="mx-auto w-full max-w-md px-2">
        <div className="border-2 border-border-strong bg-primary-container px-3.5 py-2 shadow-pixel-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Image
                src="/icons/pixel/camera.svg"
                alt=""
                width={16}
                height={16}
                aria-hidden="true"
                className="h-4 w-4 shrink-0"
              />
              <span className="font-headline text-[10px] font-bold tracking-[0.08em] text-on-surface sm:text-[11px]">
                DUOSNAP_PRINTER.EXE
              </span>
            </div>
            <span className="border-2 border-border-strong bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-bold text-on-secondary">
              {gridLabel}
            </span>
          </div>
          {/* Celah fisik tempat kertas foto keluar */}
          <div
            aria-hidden="true"
            className="mt-2 h-2 w-full border border-border-strong bg-border-strong"
          />
        </div>
      </div>

      {/* Panggung Deck 3 Kartu — overflow-x-clip menjamin 0px horizontal scroll di 375px */}
      <div
        tabIndex={0}
        onKeyDown={handleKeyDown}
        aria-roledescription="carousel"
        aria-label="Tumpukan 3 format hasil foto. Gunakan tombol panah kiri atau kanan untuk berpindah."
        className="relative -mt-1 flex min-h-[385px] w-full items-center justify-center overflow-x-clip pt-5 pb-4 focus:outline-none focus-visible:outline-2 focus-visible:outline-primary sm:min-h-[455px] sm:pt-6"
        style={{ perspective: 1100 }}
      >
        {/* Alas dot-matrix sakura halus sebagai panggung fisik */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-2 bottom-2 border-2 border-dashed border-border-subtle bg-surface-tinted/50 sm:inset-x-8"
          style={{
            backgroundImage:
              "radial-gradient(var(--color-border-subtle) 1px, transparent 1px)",
            backgroundSize: "14px 14px",
          }}
        />

        {items.map((item) => {
          const itemIndex = DECK_ORDER.indexOf(item.id);
          const slot = getRelativeSlot(itemIndex, activeIndex, DECK_ORDER.length);
          const isFront = slot === 0;
          const isHovered = !isFront && hoveredSide === item.id;

          const targetX =
            slot === 0
              ? 0
              : slot * (fanX + (isHovered && isFinePointer ? 12 : 0));
          const targetY = isFront
            ? 0
            : isHovered && isFinePointer
              ? 8
              : 18;
          const targetRotate = prefersReducedMotion
            ? 0
            : slot === 0
              ? 0
              : slot * (fanRotate + (isHovered && isFinePointer ? 1.5 : 0));
          const targetScale = isFront
            ? 1
            : isHovered && isFinePointer
              ? fanScale + 0.03
              : fanScale;

          return (
            <motion.div
              key={item.id}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : isFront
                    ? { opacity: 0, y: -46, x: 0, scale: 0.94, rotate: 0 }
                    : { opacity: 0, y: -12, x: 0, scale: 0.86, rotate: 0 }
              }
              animate={{
                opacity: isFront ? 1 : isHovered ? 0.98 : 0.86,
                x: targetX,
                y: targetY,
                scale: targetScale,
                rotate: targetRotate,
              }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.16, ease: EASE_OUT }
                  : isFront
                    ? {
                        type: "spring",
                        duration: 0.52,
                        bounce: 0.14,
                      }
                    : {
                        type: "spring",
                        duration: 0.44,
                        bounce: 0.1,
                      }
              }
              drag={isFront && !prefersReducedMotion ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.22}
              onDragStart={isFront ? handleDragStart : undefined}
              onDragEnd={isFront ? handleDragEnd : undefined}
              onMouseEnter={() => {
                if (!isFront) setHoveredSide(item.id);
              }}
              onMouseLeave={() => {
                if (hoveredSide === item.id) setHoveredSide(null);
              }}
              style={{
                zIndex: isFront ? 20 : isHovered ? 15 : 10,
                touchAction: "pan-y",
              }}
              className="absolute w-[238px] select-none sm:w-[292px]"
            >
              {/* Inner Tilt Wrapper (3D tilt hanya di kartu aktif desktop) */}
              <motion.div
                onPointerMove={isFront ? handlePointerMove : undefined}
                onPointerLeave={isFront ? handlePointerLeave : undefined}
                style={
                  isFront && isFinePointer && !prefersReducedMotion
                    ? {
                        rotateX: tiltRotateX,
                        rotateY: tiltRotateY,
                        transformStyle: "preserve-3d",
                      }
                    : undefined
                }
                className={`border-2 border-border-strong bg-surface-elevated transition-shadow duration-200 ${
                  isFront
                    ? "shadow-pixel-lg"
                    : "cursor-pointer shadow-pixel-sm hover:shadow-pixel-md"
                }`}
              >
                {/* Header Label Kartu Cetak */}
                <div
                  className={`flex items-center justify-between gap-2 border-b-2 border-border-strong px-2.5 py-1.5 ${
                    isFront ? "bg-secondary" : "bg-surface-tinted"
                  }`}
                >
                  <span className="truncate font-headline text-[10px] font-bold tracking-[0.06em] text-on-surface">
                    {item.label}
                  </span>
                  <span className="shrink-0 border border-border-strong bg-surface-elevated px-1.5 py-0.5 font-mono text-[9px] font-bold text-on-surface">
                    {item.badge}
                  </span>
                </div>

                {/* Area Foto / GIF */}
                <button
                  type="button"
                  onClick={() => {
                    if (justDraggedRef.current) return;
                    if (isFront) {
                      onInspectActive();
                    } else {
                      onChangeFormat(item.id);
                    }
                  }}
                  aria-label={
                    isFront
                      ? `Perbesar pratinjau ${item.label}`
                      : `Tampilkan ${item.label} ke depan`
                  }
                  className="group relative block w-full cursor-pointer bg-surface p-2.5 text-left focus:outline-none focus-visible:outline-2 focus-visible:outline-primary sm:p-3"
                >
                  <div className="relative flex aspect-[5/6] w-full items-center justify-center overflow-hidden border-2 border-border-strong bg-surface-tinted/60 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.caption}
                      draggable={false}
                      className="max-h-full max-w-full object-contain"
                    />
                    {isFront ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2 bottom-2 border-2 border-border-strong bg-surface-elevated/95 px-2 py-0.5 font-headline text-[9px] font-bold tracking-[0.06em] text-on-surface opacity-0 shadow-pixel-sm transition-opacity duration-150 group-hover:opacity-100"
                      >
                        KLIK PERBESAR
                      </span>
                    ) : null}
                  </div>
                </button>

                {/* Ticket Footer Cetakan */}
                <div className="flex items-center justify-between gap-2 border-t-2 border-border-strong bg-surface-elevated px-2.5 py-2 font-mono text-[10px] text-on-surface-muted">
                  <span className="truncate font-semibold text-on-surface">
                    {frameName}
                  </span>
                  {isFront ? (
                    <button
                      type="button"
                      onClick={onInspectActive}
                      className="shrink-0 cursor-pointer border border-border-strong bg-surface px-1.5 py-0.5 font-headline text-[9px] font-bold text-on-surface transition-transform active:scale-95"
                    >
                      ZOOM
                    </button>
                  ) : (
                    <span className="shrink-0 font-headline text-[9px] font-bold text-primary">
                      PILIH →
                    </span>
                  )}
                </div>
              </motion.div>
            </motion.div>
          );
        })}
      </div>

      {/* Format Selector Rail (Tepat di bawah deck — akses 1-ketuk cepat + indikator aktif) */}
      <div className="mx-auto mt-1 flex max-w-md flex-col items-center gap-2 px-2">
        <div
          role="tablist"
          aria-label="Pilih format hasil foto"
          className="grid w-full grid-cols-3 gap-1 border-2 border-border-strong bg-surface-elevated p-1 shadow-pixel-sm"
        >
          {items.map((item) => {
            const isActive = activeFormat === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onChangeFormat(item.id)}
                className={`relative min-h-[44px] cursor-pointer px-1.5 py-1 font-headline text-[10px] font-bold tracking-[0.03em] transition-colors sm:text-[11px] ${
                  isActive
                    ? "text-on-secondary"
                    : "text-on-surface-muted hover:text-on-surface"
                }`}
              >
                {isActive ? (
                  <motion.span
                    layoutId="result-deck-tab"
                    transition={
                      prefersReducedMotion ? { duration: 0.01 } : SPRING_SNAPPY
                    }
                    aria-hidden="true"
                    className="absolute inset-0 border-2 border-border-strong bg-secondary"
                  />
                ) : null}
                <span className="relative z-10 flex flex-col items-center justify-center leading-tight">
                  <span>{item.shortLabel}</span>
                  <span className="mt-0.5 font-mono text-[9px] font-semibold opacity-80">
                    {item.badge}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-center font-mono text-[11px] text-on-surface-muted">
          {items.find((i) => i.id === activeFormat)?.caption}
        </p>
      </div>
    </section>
  );
}
