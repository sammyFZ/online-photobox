import Link from "next/link";
import { PixelSectionDivider } from "./PixelSectionDivider";

export interface FooterProps {
  variant?: "landing" | "subpage";
}

/**
 * Footer minimal 16-bit dengan transisi pixel-dither (tanpa garis hitam statis)
 * dan informasi retensi privasi 7 hari.
 */
export function Footer({ variant = "landing" }: FooterProps) {
  const links =
    variant === "landing"
      ? [
          { href: "/#tentang", label: "Tentang DuoSnap" },
          { href: "/#pilihan-strip", label: "Pilihan Strip" },
          { href: "/#panduan", label: "Panduan" },
        ]
      : [
          { href: "/", label: "Beranda" },
          { href: "/login", label: "Masuk" },
        ];

  return (
    <footer className="bg-surface">
      {variant === "landing" ? (
        <PixelSectionDivider
          fromColor="#FFFFFF"
          toColor="#FFF5F8"
          accentColor="#FF9EC4"
          driftDirection="right"
        />
      ) : (
        <div
          aria-hidden="true"
          className="h-0.5 w-full border-t-2 border-dashed border-border-subtle"
        />
      )}

      <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-4 py-7 sm:px-6 md:flex-row md:items-center">
        <div className="space-y-1">
          <p className="font-headline text-xs tracking-[0.05em] text-on-surface">
            © 2026 DUOSNAP • @sammyzebua &amp; @jasminesalsabila
          </p>
          <p className="text-xs font-medium text-on-surface-muted">
            Privasi terjaga: seluruh foto dan GIF otomatis terhapus permanen setelah 7 hari.
          </p>
        </div>

        <nav
          aria-label="Navigasi footer"
          className="flex flex-wrap items-center gap-4"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-[44px] items-center font-headline text-xs font-bold tracking-[0.06em] text-on-surface transition-colors duration-150 hover:text-primary"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
