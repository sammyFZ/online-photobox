import type { ReactNode } from "react";

export interface PixelWindowProps {
  title: string;
  showCursor?: boolean;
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
      <header className="flex min-h-[36px] items-center justify-between gap-2 border-b-2 border-border-strong bg-surface-chrome px-4 py-1.5">
        <span className="truncate font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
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
