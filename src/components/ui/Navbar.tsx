"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
} from "motion/react";
import { useEffect, useState, type MouseEvent } from "react";
import { AuthRequiredModal } from "@/components/auth/AuthRequiredModal";
import { buildLoginHref } from "@/lib/history/formatters";
import {
  EASE_OUT,
  SPRING_SCROLL_TRACK,
  SPRING_SNAPPY,
  TRANSITION_OVERLAY_EXIT,
} from "@/lib/motion/presets";
import { useAuthStore } from "@/stores/useAuthStore";
import { PixelButton } from "./PixelButton";

export interface NavbarProps {
  variant?: "landing" | "subpage";
  backLabel?: string;
  backHref?: string;
  activePage?: "history";
  /** Nonaktifkan Dynamic Pixel Island melayang untuk halaman workspace fokus (seperti Studio) */
  hideFloatingIsland?: boolean;
}

const LANDING_SECTION_IDS = ["tentang", "pilihan-strip", "panduan"] as const;

/**
 * Bilah navigasi atas responsif (`375px` - `1440px+`) dengan mode **16-Bit Dynamic Pixel Island**.
 * - Di puncak layar (`scrollY < 56px`): tampil lapang tanpa garis hitam pembatas yang kaku.
 * - Saat mulai scroll ke bawah: memunculkan floating Pixel Island di bagian atas tengah
 *   lengkap dengan LED hijau arcade, scroll-spy section aktif, CTA cepat, dan bar progres scroll.
 */
export function Navbar({
  variant = "landing",
  backLabel = "← Beranda",
  backHref = "/",
  activePage,
  hideFloatingIsland = false,
}: NavbarProps) {
  const pathname = usePathname();
  const [searchString, setSearchString] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [islandMenuOpen, setIslandMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);

  const user = useAuthStore((state) => state.user);
  const hydrated = useAuthStore((state) => state.hydrated);
  const initAuth = useAuthStore((state) => state.initAuth);

  // Sinkronkan query string di client agar aman dari hydration mismatch SSR
  useEffect(() => {
    setSearchString(window.location.search);
  }, [pathname]);

  const loginHref = buildLoginHref(pathname, searchString);

  const { scrollY, scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, SPRING_SCROLL_TRACK);

  // Hanya update state React saat melewati ambang batas 56px (bukan tiap piksel scroll)
  useMotionValueEvent(scrollY, "change", (latest) => {
    const nextScrolled = latest >= 56;
    setIsScrolled((prev) => {
      if (prev !== nextScrolled) {
        if (nextScrolled) {
          setMenuOpen(false);
        } else {
          setIslandMenuOpen(false);
        }
        return nextScrolled;
      }
      return prev;
    });
  });

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  function handleNavLinkClick(
    event: MouseEvent<HTMLAnchorElement>,
    href: string,
    closeDrawers = false,
  ) {
    if (closeDrawers) {
      setMenuOpen(false);
      setIslandMenuOpen(false);
    }
    if (href === "/history" && hydrated && !user) {
      event.preventDefault();
      setAuthModalOpen(true);
    }
  }

  // Scroll-spy section aktif pada Landing Page untuk sorotan di Dynamic Pixel Island
  useEffect(() => {
    if (variant !== "landing" || typeof IntersectionObserver === "undefined") {
      return;
    }

    const elements = LANDING_SECTION_IDS.map((id) =>
      document.getElementById(id),
    ).filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      {
        rootMargin: "-35% 0px -45% 0px",
        threshold: 0.05,
      },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [variant]);

  const navLinks =
    variant === "landing"
      ? [
          { href: "/#tentang", label: "Tentang", sectionId: "tentang" },
          {
            href: "/#pilihan-strip",
            label: "Pilihan Strip",
            sectionId: "pilihan-strip",
          },
          { href: "/#panduan", label: "Panduan", sectionId: "panduan" },
          { href: "/history", label: "Riwayat", sectionId: null },
        ]
      : [
          { href: backHref, label: backLabel, sectionId: null },
          { href: "/history", label: "Riwayat", sectionId: null },
        ];

  const userBadgeLabel = user
    ? (user.displayName ?? user.email.split("@")[0] ?? "Akun")
    : null;

  return (
    <>
      {/* 1. Docked Top Header (tanpa garis hitam statis; transisi halus ke canvas) */}
      <header className="relative z-30 border-b-2 border-dashed border-border-subtle bg-surface/95">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <Link
            href="/"
            className="group inline-flex min-h-[44px] items-center gap-2.5 py-1"
          >
            <span className="pixel-group-wiggle flex h-9 w-9 shrink-0 items-center justify-center border-2 border-border-strong bg-primary shadow-pixel-sm transition-transform duration-150">
              <Image
                src="/icons/pixel/logo-camera.svg"
                alt=""
                width={20}
                height={20}
                className="h-5 w-5"
              />
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="font-headline text-[20px] leading-[1.25] text-on-surface">
                DUOSNAP
              </span>
            </span>
          </Link>

          {/* Desktop Nav */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-3 md:flex lg:gap-4"
          >
            {navLinks.map((link) => {
              const isActiveHistory =
                activePage === "history" && link.href === "/history";
              return (
                <Link
                  key={link.href + link.label}
                  href={link.href}
                  onClick={(event) => handleNavLinkClick(event, link.href)}
                  aria-current={isActiveHistory ? "page" : undefined}
                  className={`inline-flex min-h-[44px] items-center px-2.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface transition-colors duration-150 ${
                    isActiveHistory
                      ? "border-2 border-border-strong bg-secondary shadow-pixel-sm"
                      : "hover:text-primary"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}

            {!hydrated ? (
              <span
                aria-hidden="true"
                className="inline-block min-h-[44px] min-w-[92px] border-2 border-border-subtle bg-surface-tinted"
              />
            ) : userBadgeLabel ? (
              <PixelButton href="/history" variant="secondary" size="sm">
                @{userBadgeLabel}
              </PixelButton>
            ) : (
              <PixelButton href={loginHref} variant="secondary">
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

        {/* Mobile Dropdown Drawer (Docked) */}
        <AnimatePresence>
          {menuOpen ? (
            <motion.nav
              key="mobile-nav-drawer"
              aria-label="Menu navigasi mobile"
              initial={{ opacity: 0, y: -8 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { duration: 0.18, ease: EASE_OUT },
              }}
              exit={{
                opacity: 0,
                y: -6,
                transition: TRANSITION_OVERLAY_EXIT,
              }}
              style={{ transformOrigin: "top center" }}
              className="border-t-2 border-border-strong bg-surface-elevated px-4 py-3 md:hidden"
            >
              <div className="mx-auto flex max-w-6xl flex-col gap-2">
                {navLinks.map((link) => (
                  <Link
                    key={link.href + link.label}
                    href={link.href}
                    onClick={(event) =>
                      handleNavLinkClick(event, link.href, true)
                    }
                    className="flex min-h-[44px] items-center border-2 border-border-subtle bg-surface px-3 font-headline text-xs font-bold tracking-[0.06em] text-on-surface transition-colors duration-150 hover:border-border-strong"
                  >
                    {link.label}
                  </Link>
                ))}
                {!hydrated ? (
                  <span
                    aria-hidden="true"
                    className="block min-h-[44px] w-full border-2 border-border-subtle bg-surface-tinted"
                  />
                ) : userBadgeLabel ? (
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
                    href={loginHref}
                    variant="secondary"
                    fullWidth
                    onClick={() => setMenuOpen(false)}
                  >
                    Masuk
                  </PixelButton>
                )}
              </div>
            </motion.nav>
          ) : null}
        </AnimatePresence>
      </header>

      {/* 2. Floating 16-Bit Dynamic Pixel Island (muncul otomatis saat scroll >= 56px) */}
      <AnimatePresence>
        {isScrolled && !hideFloatingIsland ? (
          <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex flex-col items-center px-3 sm:px-4">
            <motion.div
              key="dynamic-pixel-island"
              initial={{ opacity: 0, y: -26, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{
                opacity: 0,
                y: -18,
                scale: 0.96,
                transition: TRANSITION_OVERLAY_EXIT,
              }}
              transition={SPRING_SNAPPY}
              className="pointer-events-auto relative w-full max-w-4xl border-2 border-border-strong bg-surface-elevated shadow-pixel-md"
            >
              <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-4">
                {/* Island Left: Brand + Blinking Arcade LED */}
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] min-w-0 shrink-0 items-center gap-1.5 sm:gap-2"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-border-strong bg-primary">
                    <Image
                      src="/icons/pixel/logo-camera.svg"
                      alt=""
                      width={16}
                      height={16}
                      className="h-4 w-4"
                    />
                  </span>
                  <span className="font-headline text-xs font-bold tracking-[0.04em] text-on-surface sm:text-sm">
                    DUOSNAP
                  </span>
                </Link>

                {/* Island Center: Desktop Nav dengan Scroll-Spy Highlight */}
                <nav
                  aria-label="Navigasi melayang"
                  className="hidden items-center gap-1 md:flex"
                >
                  {navLinks.map((link) => {
                    const isSectionActive =
                      link.sectionId !== null &&
                      activeSection === link.sectionId;
                    return (
                      <Link
                        key={`island-${link.href}-${link.label}`}
                        href={link.href}
                        onClick={(event) => handleNavLinkClick(event, link.href)}
                        className="relative inline-flex min-h-[36px] items-center px-2.5 py-1 font-headline text-[11px] font-bold tracking-[0.06em] text-on-surface transition-colors duration-150 hover:text-primary"
                      >
                        {isSectionActive ? (
                          <motion.span
                            layoutId="island-nav-active"
                            transition={SPRING_SNAPPY}
                            aria-hidden="true"
                            className="absolute inset-0 border-2 border-border-strong bg-secondary"
                          />
                        ) : null}
                        <span className="relative z-10">{link.label}</span>
                      </Link>
                    );
                  })}
                </nav>

                {/* Island Right: Quick CTA + Auth / Mobile Menu */}
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  <PixelButton
                    href="/create"
                    variant="primary"
                    size="sm"
                    className="min-h-[38px] px-2.5 py-1.5 text-[11px] sm:px-3"
                  >
                    <span className="sm:hidden">Mulai</span>
                    <span className="hidden sm:inline">Mulai Foto</span>
                  </PixelButton>

                  <div className="hidden md:block">
                    {!hydrated ? (
                      <span
                        aria-hidden="true"
                        className="block min-h-[38px] min-w-[76px] border-2 border-border-subtle bg-surface-tinted"
                      />
                    ) : userBadgeLabel ? (
                      <PixelButton
                        href="/history"
                        variant="secondary"
                        size="sm"
                        className="min-h-[38px] px-3 py-1.5 text-[11px]"
                      >
                        @{userBadgeLabel}
                      </PixelButton>
                    ) : (
                      <PixelButton
                        href={loginHref}
                        variant="secondary"
                        size="sm"
                        className="min-h-[38px] px-3 py-1.5 text-[11px]"
                      >
                        Masuk
                      </PixelButton>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setIslandMenuOpen((prev) => !prev)}
                    aria-expanded={islandMenuOpen}
                    aria-label={
                      islandMenuOpen
                        ? "Tutup menu navigasi melayang"
                        : "Buka menu navigasi melayang"
                    }
                    className="btn-arcade inline-flex min-h-[40px] min-w-[44px] items-center justify-center bg-surface-tinted px-2.5 font-headline text-[11px] font-bold text-on-surface md:hidden"
                  >
                    {islandMenuOpen ? "×" : "MENU"}
                  </button>
                </div>
              </div>

              {/* Mobile Dropdown inside Dynamic Island */}
              <AnimatePresence>
                {islandMenuOpen ? (
                  <motion.nav
                    key="island-mobile-drawer"
                    aria-label="Menu navigasi mobile melayang"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.16, ease: EASE_OUT },
                    }}
                    exit={{
                      opacity: 0,
                      y: -4,
                      transition: TRANSITION_OVERLAY_EXIT,
                    }}
                    className="border-t-2 border-border-strong bg-surface p-3 md:hidden"
                  >
                    <div className="flex flex-col gap-2">
                      {navLinks.map((link) => (
                        <Link
                          key={`island-mob-${link.href}-${link.label}`}
                          href={link.href}
                          onClick={(event) =>
                            handleNavLinkClick(event, link.href, true)
                          }
                          className="flex min-h-[44px] items-center border-2 border-border-subtle bg-surface-elevated px-3 font-headline text-xs font-bold tracking-[0.06em] text-on-surface hover:border-border-strong"
                        >
                          {link.label}
                        </Link>
                      ))}
                      {!hydrated ? (
                        <span
                          aria-hidden="true"
                          className="block min-h-[44px] w-full border-2 border-border-subtle bg-surface-tinted"
                        />
                      ) : userBadgeLabel ? (
                        <PixelButton
                          href="/history"
                          variant="secondary"
                          size="sm"
                          fullWidth
                          onClick={() => setIslandMenuOpen(false)}
                        >
                          Akun: @{userBadgeLabel}
                        </PixelButton>
                      ) : (
                        <PixelButton
                          href={loginHref}
                          variant="secondary"
                          size="sm"
                          fullWidth
                          onClick={() => setIslandMenuOpen(false)}
                        >
                          Masuk Akun
                        </PixelButton>
                      )}
                    </div>
                  </motion.nav>
                ) : null}
              </AnimatePresence>

              {/* Built-in Pixel Scroll Progress Bar di tepi bawah Island */}
              <div
                aria-hidden="true"
                className="h-1 w-full bg-surface-tinted"
              >
                <motion.div
                  style={{
                    scaleX: smoothProgress,
                    transformOrigin: "left center",
                  }}
                  className="h-full w-full bg-primary"
                />
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Pop-up Auth Required saat tamu klik Riwayat — tetap di halaman saat ini */}
      <AuthRequiredModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
    </>
  );
}
