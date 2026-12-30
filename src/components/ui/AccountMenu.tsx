"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import type { UserProfile } from "@/lib/api/types";
import { EASE_OUT, TRANSITION_OVERLAY_EXIT } from "@/lib/motion/presets";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/stores/useAuthStore";

export interface AccountMenuProps {
  user: UserProfile;
  /** Label singkat akun tanpa awalan `@` */
  badgeLabel: string;
  /**
   * - `"dropdown"`: trigger tombol + popover pixel untuk header desktop & island desktop.
   * - `"inline"`: kartu ringkas tanpa nested shadow untuk di dalam mobile drawer (`375px`).
   */
  mode?: "dropdown" | "inline";
  /** Ukuran kompak untuk Dynamic Pixel Island desktop */
  compact?: boolean;
  /** Callback opsional saat navigasi / keluar selesai (mis. menutup mobile drawer) */
  onActionComplete?: () => void;
}

/**
 * Menu akun 16-bit Sakura Arcade untuk Navbar & Dynamic Pixel Island.
 * - Klik `@username` membuka dropdown berisi **Riwayat 7 Hari** dan **Keluar Akun** (ghost/transparan pixel).
 * - Animasi buka/tutup origin-aware (`top right`), interruptible, dan patuh `prefers-reduced-motion`.
 * - Tanpa `backdrop-blur` (patuh `DESIGN.md` Anti-Slop).
 */
export function AccountMenu({
  user,
  badgeLabel,
  mode = "dropdown",
  compact = false,
  onActionComplete,
}: AccountMenuProps) {
  const router = useRouter();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Tutup dropdown saat klik di luar area menu atau tekan Escape
  useEffect(() => {
    if (mode !== "dropdown" || !open) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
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
  }, [mode, open]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        throw error;
      }
      useAuthStore.getState().clearUser();
      setOpen(false);
      onActionComplete?.();
      toast({
        variant: "info",
        title: "BERHASIL KELUAR",
        description: "Kamu sekarang kembali ke mode tamu.",
      });
      router.push("/");
      router.refresh();
    } catch {
      toast({
        variant: "error",
        title: "GAGAL KELUAR AKUN",
        description: "Silakan muat ulang halaman dan coba lagi.",
      });
    } finally {
      setSigningOut(false);
    }
  }

  // Mode inline khusus mobile drawer (lebar 375px — nol overflow, nol bentrok)
  if (mode === "inline") {
    return (
      <div className="space-y-2.5 border-2 border-border-strong bg-surface p-2.5">
        <div className="flex items-center gap-2 border-b-2 border-dashed border-border-subtle pb-2">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 shrink-0 border border-border-strong bg-tertiary"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-headline text-xs font-bold tracking-[0.05em] text-on-surface">
              @{badgeLabel}
            </p>
            {user.email ? (
              <p className="truncate font-mono text-[10px] text-on-surface-muted">
                {user.email}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/history"
            onClick={() => onActionComplete?.()}
            className="btn-arcade inline-flex min-h-[44px] items-center justify-center gap-1.5 bg-secondary px-3 py-2 font-headline text-[11px] font-bold tracking-[0.05em] text-on-secondary shadow-pixel-sm"
          >
            <Image
              src="/icons/pixel/history.svg"
              alt=""
              width={14}
              height={14}
              className="h-3.5 w-3.5 shrink-0"
            />
            <span>Riwayat</span>
          </Link>

          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 border-2 border-dashed border-error/65 bg-transparent px-3 py-2 font-headline text-[11px] font-bold tracking-[0.05em] text-error transition-colors duration-150 hover:border-solid hover:border-error hover:bg-error-container/50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Image
              src="/icons/pixel/close.svg"
              alt=""
              width={14}
              height={14}
              className="h-3.5 w-3.5 shrink-0"
            />
            <span>{signingOut ? "..." : "Keluar"}</span>
          </button>
        </div>
      </div>
    );
  }

  // Mode dropdown khusus desktop header & desktop Dynamic Pixel Island
  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Menu akun @${badgeLabel}`}
        onClick={() => setOpen((prev) => !prev)}
        className={`btn-arcade inline-flex items-center justify-between gap-2 font-headline font-bold tracking-[0.05em] text-on-surface shadow-pixel-sm transition-colors duration-150 ${
          compact
            ? "min-h-[38px] px-2.5 py-1.5 text-[11px]"
            : "min-h-[44px] px-3.5 py-2 text-xs"
        } ${
          open
            ? "bg-secondary text-on-secondary"
            : "bg-surface-elevated hover:bg-surface-tinted"
        }`}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 shrink-0 border border-border-strong bg-tertiary"
          />
          <span className="max-w-[132px] truncate">@{badgeLabel}</span>
        </span>
        <motion.span
          aria-hidden="true"
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.16, ease: EASE_OUT }}
          className="flex h-4 w-4 shrink-0 items-center justify-center border border-border-strong bg-surface-elevated"
        >
          <Image
            src="/icons/pixel/chevron-down.svg"
            alt=""
            width={12}
            height={12}
            className="h-3 w-3"
          />
        </motion.span>
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            key="account-menu-popover"
            role="menu"
            aria-label="Opsi akun"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -6, scale: 0.96 }
            }
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.16, ease: EASE_OUT },
            }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.1 } }
                : {
                    opacity: 0,
                    y: -4,
                    scale: 0.97,
                    transition: TRANSITION_OVERLAY_EXIT,
                  }
            }
            style={{ transformOrigin: "top right" }}
            className="absolute top-full right-0 z-50 mt-2 w-56 border-2 border-border-strong bg-surface-elevated/95 p-2 shadow-pixel-md"
          >
            {/* Header info akun */}
            <div className="mb-2 border-b-2 border-dashed border-border-subtle px-1.5 pb-2">
              <p className="truncate font-headline text-xs font-bold tracking-[0.05em] text-on-surface">
                @{badgeLabel}
              </p>
              {user.email ? (
                <p className="mt-0.5 truncate font-mono text-[10px] text-on-surface-muted">
                  {user.email}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              {/* Item 1: Pergi ke Riwayat */}
              <Link
                href="/history"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onActionComplete?.();
                }}
                className="group flex min-h-[42px] items-center justify-between gap-2 border-2 border-border-subtle bg-surface px-2.5 py-2 font-headline text-[11px] font-bold tracking-[0.05em] text-on-surface transition-colors duration-150 hover:border-border-strong hover:bg-primary-container"
              >
                <span className="inline-flex items-center gap-2">
                  <Image
                    src="/icons/pixel/history.svg"
                    alt=""
                    width={16}
                    height={16}
                    className="h-4 w-4 shrink-0"
                  />
                  <span>Riwayat 7 Hari</span>
                </span>
                <span
                  aria-hidden="true"
                  className="font-headline text-[10px] text-primary opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                >
                  ▶
                </span>
              </Link>

              {/* Item 2: Keluar (gaya ghost / transparan bertema pixel) */}
              <button
                type="button"
                role="menuitem"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="flex min-h-[42px] w-full cursor-pointer items-center gap-2 border-2 border-dashed border-error/55 bg-transparent px-2.5 py-2 font-headline text-[11px] font-bold tracking-[0.05em] text-error transition-colors duration-150 hover:border-solid hover:border-error hover:bg-error-container/50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Image
                  src="/icons/pixel/close.svg"
                  alt=""
                  width={16}
                  height={16}
                  className="h-4 w-4 shrink-0"
                />
                <span>{signingOut ? "Keluar..." : "Keluar Akun"}</span>
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
