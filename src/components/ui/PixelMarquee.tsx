const MARQUEE_ITEMS = [
  "SOLO & DUO REAL-TIME",
  "36 KOMBINASI FRAME & GRID",
  "DUAL-GIF HINGGA 5 DETIK",
  "AI HAPUS BACKGROUND DI BROWSER",
  "PRIVASI TERJAGA 7 HARI",
] as const;

function MarqueeTrack({ hidden = false }: { hidden?: boolean }) {
  return (
    <div
      aria-hidden={hidden || undefined}
      className="flex shrink-0 items-center gap-6 pr-6"
    >
      {MARQUEE_ITEMS.map((item) => (
        <span
          key={item}
          className="inline-flex items-center gap-6 font-headline text-xs font-bold tracking-[0.06em] whitespace-nowrap text-on-secondary"
        >
          <span>{item}</span>
          <span aria-hidden="true" className="text-primary">
            ◆
          </span>
        </span>
      ))}
    </div>
  );
}

/**
 * Pita teks berjalan bergaya event arcade 16-bit.
 * Otomatis berhenti saat hover/fokus atau saat reduced-motion aktif.
 */
export function PixelMarquee() {
  return (
    <div
      aria-label="Sorotan fitur DuoSnap"
      className="pixel-marquee-wrap overflow-hidden border-y-2 border-border-strong bg-secondary py-2.5"
    >
      <div className="animate-pixel-marquee">
        <MarqueeTrack />
        <MarqueeTrack hidden />
      </div>
    </div>
  );
}
