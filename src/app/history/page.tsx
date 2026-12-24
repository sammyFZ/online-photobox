import type { Metadata } from "next";
import { HistoryClient } from "@/components/history/HistoryClient";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";

export const metadata: Metadata = {
  title: "Riwayat 7 Hari — DuoSnap",
  description:
    "Akses kembali seluruh photo strip PNG dan Dual-GIF yang tersimpan aktif selama 7 hari di akun DuoSnap-mu.",
};

export default function HistoryPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-pixel-dots">
      <Navbar variant="subpage" backLabel="← Beranda" backHref="/" activePage="history" />
      <main className="flex-1">
        <HistoryClient />
      </main>
      <Footer variant="subpage" />
    </div>
  );
}
