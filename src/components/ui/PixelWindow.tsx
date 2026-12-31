import type { ReactNode } from "react";

export type PixelWindowChrome = "window" | "panel";

export interface PixelWindowProps {
  title: string;
  /** `window` untuk kontainer utama & modal (shadow 8px + title bar `.EXE`); `panel` untuk panel pendamping datar tanpa false-affordance boxes */
  chrome?: PixelWindowChrome;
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
 * Kontainer retro 16-bit (`window` atau `panel`) berbasis grid spasi 4/8pt.
 * Gunakan `chrome="panel"` untuk kartu pendamping agar tidak menumpuk *chrome* dekoratif.
 */
export function PixelWindow({
  title,
  chrome = "window",
  showCursor = false,
  liveLed = false,
  rightSlot,
  footerSlot,
  bodyClassName = "bg-surface-elevated p-4 sm:p-6",
  className = "",
  children,
}: PixelWindowProps) {
  const isPanel = chrome === "panel";

  return (
    <section
      className={`border-2 border-border-strong bg-surface-elevated ${
        isPanel ? "" : "shadow-pixel-lg"
      } ${className}`}
    >
      <header
        className={`flex min-h-10 items-center justify-between gap-2 px-4 ${
          isPanel
            ? "border-b-2 border-dashed border-border-subtle bg-surface py-3"
            : "border-b-2 border-border-strong bg-surface-chrome py-2"
        }`}
      >
        <span className="inline-flex min-w-0 items-center gap-2 font-headline text-xs font-bold tracking-[0.04em] text-on-surface">
          {liveLed ? (
            <span
              aria-hidden="true"
              className="animate-arcade-led inline-block h-3 w-3 shrink-0 border-2 border-border-strong bg-tertiary shadow-pixel-sm"
            />
          ) : null}
          <span className="truncate">
            {title}
            {!isPanel && showCursor ? (
              <span
                aria-hidden="true"
                className="animate-pixel-cursor-blink ml-1 inline-block"
              >
                _
              </span>
            ) : null}
          </span>
        </span>
        {rightSlot ? (
          <div className="shrink-0">{rightSlot}</div>
        ) : !isPanel ? (
          <div className="flex shrink-0 items-center gap-1" aria-hidden="true">
            <span className="h-3 w-3 border-2 border-border-strong bg-primary-container" />
            <span className="h-3 w-3 border-2 border-border-strong bg-secondary" />
            <span className="h-3 w-3 border-2 border-border-strong bg-tertiary-container" />
          </div>
        ) : null}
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
