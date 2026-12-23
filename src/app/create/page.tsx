import type { Metadata } from "next";
import { Suspense } from "react";
import { CreateRoomClient } from "@/components/create/CreateRoomClient";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";

export const metadata: Metadata = {
  title: "Buat Room & Pilih Frame — DuoSnap",
  description:
    "Pilih mode Solo atau Duo, tentukan ukuran grid 1×1 sampai 2×3, dan pilih dari 36 kombinasi frame di DuoSnap.",
};

function CreateRoomFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6">
      <div className="border-2 border-border-strong bg-surface-elevated p-6 shadow-pixel-md">
        <p className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
          MEMUAT KONFIGURASI FRAME...
        </p>
      </div>
    </div>
  );
}

export default function CreatePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-pixel-dots">
      <Navbar variant="subpage" backLabel="← Beranda" backHref="/" />
      <main className="flex-1">
        <Suspense fallback={<CreateRoomFallback />}>
          <CreateRoomClient />
        </Suspense>
      </main>
      <Footer variant="subpage" />
    </div>
  );
}
