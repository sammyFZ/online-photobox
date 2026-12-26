import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";

export const metadata: Metadata = {
  title: "Buat Akun — DuoSnap",
  description:
    "Daftar gratis di DuoSnap untuk menyimpan riwayat photo strip PNG dan Dual-GIF selama 7 hari.",
};

function RegisterFallback() {
  return (
    <div className="w-full max-w-[448px] border-2 border-border-strong bg-surface-elevated p-6 shadow-pixel-lg">
      <p className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
        MEMUAT FORM DAFTAR...
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-pixel-dots">
      <Navbar variant="subpage" backLabel="← Kembali" backHref="/" />
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6 lg:py-14">
        <Suspense fallback={<RegisterFallback />}>
          <AuthForm mode="register" />
        </Suspense>
      </main>
      <Footer variant="subpage" />
    </div>
  );
}
