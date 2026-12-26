import type { ReactNode } from "react";

export interface PixelWindowProps {
  title: string;
  showCursor?: boolean;
  /** Menampilkan lampu LED hijau kotak 16-bit berkedip di sebelah judul jendela */
  liveLed?: boolean;
  rightSlot?: ReactNode;
  footerSlot?: ReactNode;
  bodyClassName?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Kontainer jendela retro bergaya OS 16-bit (`#FFD1E3` header bar + shadow 6px).
 * Gunakan maksimal 1 lapis kartu berbayangan untuk mematuhi aturan Anti Nested-Box.
 */
export function PixelWindow({
  title,
  showCursor = false,
  liveLed = false,
  rightSlot,
  footerSlot,
  bodyClassName = "bg-surface-elevated p-5",
  className = "",
  children,
}: PixelWindowProps) {
  return (
    <section
      className={`border-2 border-border-strong bg-surface-elevated shadow-pixel-lg ${className}`}
    >
      <header className="flex min-h-[36px] items-center justify-between gap-2 border-b-2 border-border-strong bg-surface-chrome px-3.5 py-1.5 sm:px-4">
        <span className="inline-flex min-w-0 items-center gap-2 font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
          {liveLed ? (
            <span
              aria-hidden="true"
              className="animate-arcade-led inline-block h-2.5 w-2.5 shrink-0 border border-border-strong bg-tertiary shadow-[1px_1px_0px_#2A121F]"
            />
          ) : null}
          <span className="truncate">
            {title}
            {showCursor ? (
              <span
                aria-hidden="true"
                className="animate-pixel-cursor-blink ml-0.5 inline-block"
              >
                _
              </span>
            ) : null}
          </span>
        </span>
        {rightSlot ? (
          <div className="shrink-0">{rightSlot}</div>
        ) : (
          <div className="flex shrink-0 items-center gap-1" aria-hidden="true">
            <span className="h-3 w-3 border-2 border-border-strong bg-primary-container" />
            <span className="h-3 w-3 border-2 border-border-strong bg-secondary" />
            <span className="h-3 w-3 border-2 border-border-strong bg-tertiary-container" />
          </div>
        )}
      </header>

      <div className={bodyClassName}>{children}</div>

      {footerSlot ? (
        <div className="border-t-2 border-border-strong bg-surface-elevated">
          {footerSlot}
        </div>
      ) : null}
    </section>
  );
}
