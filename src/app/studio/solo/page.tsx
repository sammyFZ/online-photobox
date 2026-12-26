import type { Metadata } from "next";
import { Suspense } from "react";
import { SoloStudioClient } from "@/components/studio/SoloStudioClient";

export const metadata: Metadata = {
  title: "Ruang Foto Solo — DuoSnap",
  description:
    "Ambil foto strip 1×1 hingga 2×3 sendirian dengan AI hapus latar, hitung mundur 5 detik, dan Dual-GIF otomatis di DuoSnap.",
};

export default function SoloStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-surface p-6 font-headline text-sm font-bold text-on-surface">
          MEMUAT STUDIO SOLO...
        </div>
      }
    >
      <SoloStudioClient />
    </Suspense>
  );
}
