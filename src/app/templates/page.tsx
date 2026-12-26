import type { Metadata } from "next";
import { TemplatesCatalogClient } from "@/components/templates/TemplatesCatalogClient";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";

export const metadata: Metadata = {
  title: "Katalog Strip & Template — DuoSnap",
  description:
    "Jelajahi 6 ukuran grid dinamis (1×1 sampai 2×3) dan 6 gaya bingkai Sakura 16-Bit Arcade di DuoSnap.",
};

export default function TemplatesPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-pixel-dots">
      <Navbar variant="subpage" backLabel="← Kembali ke Beranda" backHref="/" />
      <main className="flex-1">
        <TemplatesCatalogClient />
      </main>
      <Footer variant="subpage" />
    </div>
  );
}
