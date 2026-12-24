"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  EASE_OUT,
  TRANSITION_OVERLAY_EXIT,
} from "@/lib/motion/presets";

export interface PixelSelectOption<T extends string = string> {
  value: T;
  label: string;
  /** Label ringkas opsional di kanan item (misal "4 POSE" atau "6") */
  badge?: string;
  /** Kotak warna mini 12x12 opsional di kiri item */
  swatchHex?: string;
}

export interface PixelSelectProps<T extends string = string> {
  id?: string;
  ariaLabel: string;
  value: T;
  options: readonly PixelSelectOption<T>[];
  onChange: (nextValue: T) => void;
  className?: string;
}

/**
 * Dropdown kustom bertema **Sakura 16-Bit Arcade** (menggantikan `<select>` OS polos).
 * - Geometri pixel tajam `0px`, border `2px solid #2A121F`, bayangan keras `4px 4px 0px`.
 * - Animasi buka/tutup origin-aware (`transform-origin: top center`), interruptible.
 * - Aksesibel penuh: keyboard ArrowUp/ArrowDown/Enter/Escape, klik luar, `role="listbox"`.
 */
export function PixelSelect<T extends string = string>({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  className = "",
}: PixelSelectProps<T>) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const listboxId = `${triggerId}-listbox`;

  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(() =>
    Math.max(
      0,
      options.findIndex((opt) => opt.value === value),
    ),
  );

  const selectedOption =
    options.find((opt) => opt.value === value) ?? options[0];

  // Tutup saat klik di luar dropdown atau tekan Escape global
  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function handleToggle() {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const currentIdx = options.findIndex((opt) => opt.value === value);
        setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
      }
      return next;
    });
  }

  function handleSelect(nextValue: T) {
    onChange(nextValue);
    setOpen(false);
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        const currentIdx = options.findIndex((opt) => opt.value === value);
        setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
        setOpen(true);
      } else {
        setHighlightedIndex((prev) => (prev + 1) % options.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        const currentIdx = options.findIndex((opt) => opt.value === value);
        setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
        setOpen(true);
      } else {
        setHighlightedIndex(
          (prev) => (prev - 1 + options.length) % options.length,
        );
      }
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      if (open) {
        event.preventDefault();
        const highlighted = options[highlightedIndex];
        if (highlighted) {
          handleSelect(highlighted.value);
        }
      }
    }
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={triggerId}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={handleToggle}
        onKeyDown={handleTriggerKeyDown}
        className={`btn-arcade flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left font-headline text-xs font-bold tracking-[0.06em] text-on-surface ${
          open
            ? "bg-secondary shadow-pixel-sm"
            : "bg-surface-elevated shadow-pixel-sm"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selectedOption?.swatchHex ? (
            <span
              aria-hidden="true"
              style={{ backgroundColor: selectedOption.swatchHex }}
              className="h-3.5 w-3.5 shrink-0 border border-border-strong"
            />
          ) : null}
          <span className="truncate">{selectedOption?.label ?? ""}</span>
        </span>

        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.16, ease: EASE_OUT }}
          className="flex h-5 w-5 shrink-0 items-center justify-center border border-border-strong bg-surface-tinted"
        >
          <Image
            src="/icons/pixel/chevron-down.svg"
            alt=""
            width={14}
            height={14}
            className="h-3.5 w-3.5"
          />
        </motion.span>
      </button>

      <AnimatePresence>
        {open ? (
          <motion.ul
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: -6, scaleY: 0.94 }}
            animate={{
              opacity: 1,
              y: 0,
              scaleY: 1,
              transition: { duration: 0.16, ease: EASE_OUT },
            }}
            exit={{
              opacity: 0,
              y: -4,
              scaleY: 0.96,
              transition: TRANSITION_OVERLAY_EXIT,
            }}
            style={{ transformOrigin: "top center" }}
            className="absolute right-0 left-0 z-40 mt-1.5 max-h-72 overflow-y-auto border-2 border-border-strong bg-surface-elevated p-1 shadow-pixel-md"
          >
            {options.map((option, index) => {
              const isSelected = option.value === value;
              const isHighlighted = index === highlightedIndex;

              return (
                <li
                  key={option.value}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onClick={() => handleSelect(option.value)}
                  className={`flex min-h-[40px] cursor-pointer items-center justify-between gap-2 px-2.5 py-2 font-headline text-xs tracking-[0.05em] transition-colors duration-100 ${
                    isSelected
                      ? "border-2 border-border-strong bg-secondary font-bold text-on-secondary"
                      : isHighlighted
                        ? "border-2 border-border-strong bg-primary-container font-bold text-on-surface"
                        : "border-2 border-transparent text-on-surface"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`w-3 shrink-0 font-headline text-[11px] font-bold ${
                        isSelected || isHighlighted
                          ? "text-primary"
                          : "opacity-0"
                      }`}
                    >
                      ▶
                    </span>
                    {option.swatchHex ? (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: option.swatchHex }}
                        className="h-3.5 w-3.5 shrink-0 border border-border-strong"
                      />
                    ) : null}
                    <span className="truncate">{option.label}</span>
                  </span>

                  <span className="flex shrink-0 items-center gap-1.5">
                    {option.badge ? (
                      <span className="border border-border-strong bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] font-semibold text-on-surface">
                        {option.badge}
                      </span>
                    ) : null}
                    {isSelected ? (
                      <span
                        aria-hidden="true"
                        className="font-headline text-xs font-bold text-on-secondary"
                      >
                        ✓
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
