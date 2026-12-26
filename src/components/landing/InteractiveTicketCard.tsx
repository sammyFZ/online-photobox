"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useState } from "react";
import { SPRING_PLAYFUL } from "@/lib/motion/presets";

/**
 * Tiket photobox 16-bit interaktif di section "Tentang DuoSnap".
 * Memiliki efek pixel-sheen tajam saat hover desktop dan aksi "stempel tiket" menuju `/create`.
 */
export function InteractiveTicketCard() {
  const router = useRouter();
  const [stamped, setStamped] = useState(false);

  function handleClaimTicket() {
    if (stamped) return;
    setStamped(true);
    setTimeout(() => {
      router.push("/create");
    }, 220);
  }

  return (
    <div className="pixel-card-lift pixel-ticket-sheen mt-1 w-full border-2 border-border-strong bg-surface-tinted shadow-pixel-md">
      <div className="flex items-center justify-between gap-2 border-b-2 border-border-strong bg-primary px-4 py-2 text-on-primary">
        <span className="font-headline text-xs font-bold tracking-[0.06em]">
          TIKET PHOTOBOX • SOLO &amp; DUO
        </span>
        <Image
          src="/icons/pixel/ticket-camera.svg"
          alt=""
          width={16}
          height={16}
          className="h-4 w-4 shrink-0"
        />
      </div>

      <div className="space-y-2.5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-border-subtle pb-1.5">
          <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
            MODE
          </span>
          <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
            DUO JARAK JAUH &amp; SOLO
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-border-subtle pb-1.5">
          <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
            AKSES
          </span>
          <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
            TANPA INSTAL &amp; GRATIS
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
            PRIVASI
          </span>
          <span className="font-headline text-xs font-bold tracking-[0.06em] text-primary">
            TERHAPUS OTOMATIS 7 HARI
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-border-strong pt-2.5">
          <span className="font-mono text-xs font-semibold tracking-[0.06em] text-on-surface-muted">
            #DUO-2026-SNAP
          </span>

          <motion.button
            type="button"
            onClick={handleClaimTicket}
            animate={stamped ? { scale: [1, 1.08, 0.98, 1] } : undefined}
            transition={SPRING_PLAYFUL}
            className={`btn-arcade inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1 font-headline text-xs font-bold tracking-[0.06em] shadow-pixel-sm ${
              stamped
                ? "bg-secondary text-on-secondary"
                : "bg-tertiary-container text-on-surface"
            }`}
          >
            {stamped ? "✓ TIKET DIAMBIL!" : "PAKAI TIKET →"}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
