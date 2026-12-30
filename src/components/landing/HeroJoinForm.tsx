"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PixelButton } from "@/components/ui/PixelButton";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import type { RoomInfoResponseData } from "@/lib/api/types";
import {
  isValidRoomCode,
  normalizeRoomCode,
} from "@/lib/canvas/frame-catalog";
import { getOrCreateGuestToken } from "@/stores/guest-token";

/**
 * Form inline untuk bergabung ke room Duo menggunakan kode `#SNAP-XXXX`.
 */
export function HeroJoinForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [codeInput, setCodeInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeRoomCode(codeInput);

    if (!isValidRoomCode(normalized)) {
      toast({
        variant: "warning",
        title: "FORMAT KODE ROOM TIDAK VALID",
        description: "Gunakan format #SNAP-XXXX (contoh: SNAP-7X9K).",
      });
      return;
    }

    setSubmitting(true);
    try {
      const guestToken = getOrCreateGuestToken();
      const room = await apiFetch<RoomInfoResponseData>(
        `/api/rooms/${encodeURIComponent(normalized)}`,
        {
          headers: guestToken ? { "x-guest-token": guestToken } : undefined,
        },
      );

      if (room.status === "completed") {
        router.push(`/r/${encodeURIComponent(normalized)}`);
        return;
      }

      if (room.isFull && !room.role) {
        toast({
          variant: "warning",
          title: "ROOM SUDAH PENUH",
          description: `Room #${normalized} sudah terisi 2/2 peserta.`,
        });
        return;
      }

      router.push(`/room/${normalized}`);
    } catch (error) {
      if (error instanceof ApiClientError) {
        toast({
          variant: "error",
          title: "GAGAL MEMBUKA ROOM",
          description:
            error.status === 404
              ? `Room #${normalized} tidak ditemukan. Periksa kembali kodenya.`
              : error.message,
        });
      } else {
        toast({
          variant: "error",
          title: "GALAT • KONEKSI GAGAL",
          description: "Tidak dapat menghubungi server. Coba lagi sebentar.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full max-w-[448px] flex-col gap-1.5 pt-1"
    >
      <label
        htmlFor="hero-room-code"
        className="font-headline text-xs font-bold tracking-[0.05em] text-on-surface"
      >
        PUNYA KODE ROOM DARI TEMAN?
      </label>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <input
          id="hero-room-code"
          name="roomCode"
          type="text"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value)}
          placeholder="MASUKKAN KODE ROOM..."
          autoCapitalize="characters"
          autoComplete="off"
          className="min-h-[44px] flex-1 border-2 border-border-strong bg-surface-elevated px-4 py-2.5 font-sans text-sm font-medium tracking-[0.05em] text-on-surface uppercase placeholder:text-on-surface-muted"
        />
        <PixelButton
          type="submit"
          variant="accent"
          loading={submitting}
          className="sm:px-6"
        >
          {submitting ? "Cek..." : "Gabung"}
        </PixelButton>
      </div>

      <p className="text-xs font-medium text-on-surface-muted">
        Tanpa install. Foto &amp; GIF aktif 7 hari.
      </p>
    </form>
  );
}
