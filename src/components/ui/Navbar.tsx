"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import type { MeResponseData, UserProfile } from "@/lib/api/types";
import { PixelButton } from "./PixelButton";

export interface NavbarProps {
  variant?: "landing" | "subpage";
  backLabel?: string;
  backHref?: string;
}

/**
 * Bilah navigasi atas responsif (`375px` - `1440px+`).
 * Memeriksa `/api/me` secara opsional tanpa memblokir pengguna tamu.
 */
export function Navbar({
  variant = "landing",
  backLabel = "← Beranda",
  backHref = "/",
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<MeResponseData>("/api/me")
      .then((data) => {
        if (active && data.authenticated && data.user) {
          setUser(data.user);
        }
      })
      .catch(() => {
        // Endpoint auth/profil mungkin belum tersedia atau tamu belum login — abaikan diam-diam
      });
    return () => {
      active = false;
    };
  }, []);

  const navLinks =
    variant === "landing"
      ? [
          { href: "/#tentang", label: "Tentang" },
          { href: "/#pilihan-strip", label: "Pilihan Strip" },
          { href: "/#panduan", label: "Panduan" },
          { href: "/history", label: "Riwayat" },
        ]
      : [
          { href: backHref, label: backLabel },
          { href: "/history", label: "Riwayat" },
        ];

  const userBadgeLabel = user
    ? (user.displayName ?? user.email.split("@")[0] ?? "Akun")
    : null;

  return (
    <header className="border-b-2 border-border-strong bg-surface">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
        <Link
          href="/"
          className="group inline-flex min-h-[44px] items-center gap-2 py-1"
        >
          <span className="pixel-group-wiggle flex h-9 w-9 shrink-0 items-center justify-center border-2 border-border-strong bg-primary shadow-pixel-sm transition-transform duration-100 group-hover:-translate-y-0.5">
            <Image
              src="/icons/pixel/logo-camera.svg"
              alt=""
              width={20}
              height={20}
              className="h-5 w-5"
            />
          </span>
          <span className="font-headline text-[20px] leading-[1.25] text-on-surface">
            DUOSNAP
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-3 md:flex lg:gap-4"
        >
          {navLinks.map((link) => (
            <Link
              key={link.href + link.label}
              href={link.href}
              className="inline-flex min-h-[44px] items-center px-2 font-headline text-xs font-bold tracking-[0.06em] text-on-surface hover:text-primary"
            >
              {link.label}
            </Link>
          ))}

          {userBadgeLabel ? (
            <PixelButton href="/history" variant="secondary" size="sm">
              @{userBadgeLabel}
            </PixelButton>
          ) : (
            <PixelButton href="/login" variant="secondary">
              Masuk
            </PixelButton>
          )}
        </nav>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          className="btn-arcade inline-flex min-h-[44px] min-w-[44px] items-center justify-center bg-surface-elevated px-3 font-headline text-xs font-bold text-on-surface shadow-pixel-sm md:hidden"
        >
          {menuOpen ? "TUTUP" : "MENU"}
        </button>
      </div>

      {/* Mobile Dropdown Drawer */}
      {menuOpen ? (
        <nav
          aria-label="Menu navigasi mobile"
          className="animate-pixel-step-in border-t-2 border-border-strong bg-surface-elevated px-4 py-3 md:hidden"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-2">
            {navLinks.map((link) => (
              <Link
                key={link.href + link.label}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[44px] items-center border-2 border-border-subtle bg-surface px-3 font-headline text-xs font-bold tracking-[0.06em] text-on-surface hover:border-border-strong"
              >
                {link.label}
              </Link>
            ))}
            {userBadgeLabel ? (
              <PixelButton
                href="/history"
                variant="secondary"
                fullWidth
                onClick={() => setMenuOpen(false)}
              >
                Akun: @{userBadgeLabel}
              </PixelButton>
            ) : (
              <PixelButton
                href="/login"
                variant="secondary"
                fullWidth
                onClick={() => setMenuOpen(false)}
              >
                Masuk
              </PixelButton>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
