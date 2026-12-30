import type { Metadata } from "next";
import { Suspense } from "react";
import { DuoRoomClient } from "@/components/room/DuoRoomClient";

export const metadata: Metadata = {
  title: "Ruang Foto Duo — DuoSnap",
  description:
    "Sesi photobox kolaboratif 2 orang secara real-time dengan video LiveKit, latar AI gabungan, dan Dual-GIF.",
};

interface DuoRoomPageProps {
  params: Promise<{ code: string }>;
}

export default async function DuoRoomPage({ params }: DuoRoomPageProps) {
  const { code } = await params;

  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-surface p-6 font-headline text-sm font-bold text-on-surface">
          MEMBUKA RUANG FOTO DUO...
        </div>
      }
    >
      <DuoRoomClient roomCode={code} />
    </Suspense>
  );
}
