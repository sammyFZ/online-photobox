import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionResultClient } from "@/components/result/SessionResultClient";

export const metadata: Metadata = {
  title: "Hasil Foto & Bagikan — DuoSnap",
  description:
    "Unduh photo strip PNG resolusi penuh, Highlight GIF, dan Live-Strip GIF kamu, atau bagikan lewat tautan & QR Code (aktif 7 hari).",
};

interface SessionResultPageProps {
  params: Promise<{ id: string }>;
}

export default async function SessionResultPage({
  params,
}: SessionResultPageProps) {
  const { id } = await params;

  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-surface p-6 font-headline text-sm font-bold text-on-surface">
          MEMUAT HASIL FOTO...
        </div>
      }
    >
      <SessionResultClient sessionId={id} />
    </Suspense>
  );
}
