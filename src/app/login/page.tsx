import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";

export const metadata: Metadata = {
  title: "Masuk Akun — DuoSnap",
  description:
    "Masuk ke DuoSnap dengan Google atau Email untuk menyimpan riwayat photo strip dan GIF-mu selama 7 hari.",
};

function AuthFallback() {
  return (
    <div className="w-full max-w-[448px] border-2 border-border-strong bg-surface-elevated p-6 shadow-pixel-lg">
      <p className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
        MEMUAT FORM MASUK...
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-pixel-dots">
      <Navbar variant="subpage" backLabel="← Kembali" backHref="/" />
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6 lg:py-16">
        <Suspense fallback={<AuthFallback />}>
          <AuthForm mode="login" />
        </Suspense>
      </main>
      <Footer variant="subpage" />
    </div>
  );
}
