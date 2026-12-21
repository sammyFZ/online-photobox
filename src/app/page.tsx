export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl items-center justify-center px-4 py-12">
      <section className="w-full max-w-xl border-2 border-border-strong bg-surface-elevated shadow-pixel-lg">
        <header className="flex h-9 items-center justify-between border-b-2 border-border-strong bg-surface-chrome px-3">
          <span className="font-headline text-xs tracking-wider text-on-surface">
            DUOSNAP_SETUP.EXE
          </span>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-3 w-3 border-2 border-border-strong bg-primary-container" />
            <span className="h-3 w-3 border-2 border-border-strong bg-secondary" />
            <span className="h-3 w-3 border-2 border-border-strong bg-tertiary-container" />
          </div>
        </header>

        <div className="flex flex-col gap-5 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="border-2 border-border-strong bg-tertiary-container px-2.5 py-1 font-mono text-xs font-semibold tracking-wider text-on-surface">
              FASE 1 • FONDASI
            </span>
            <span className="border-2 border-border-strong bg-secondary px-2.5 py-1 font-mono text-xs font-semibold tracking-wider text-on-secondary">
              NEXT.JS 15
            </span>
          </div>

          <h1 className="font-headline text-[28px] leading-[1.2] font-bold tracking-tight text-on-surface md:text-[40px] md:leading-[1.15]">
            DUOSNAP
          </h1>

          <p className="text-base leading-relaxed font-medium text-on-surface-muted">
            Scaffolding awal proyek online photobox dengan sistem desain{" "}
            <strong className="font-semibold text-on-surface">
              Sakura 16-Bit Arcade
            </strong>{" "}
            sudah siap. Berikutnya: hubungkan Supabase, pasang aset template di{" "}
            <code className="font-mono text-sm text-on-surface">
              public/frames/
            </code>
            , dan bangun alur 4 langkah photobox.
          </p>

          <hr className="border-0 border-t-2 border-dashed border-border-subtle" />

          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-headline text-xs text-on-surface-muted">
                ALUR BOOTH
              </dt>
              <dd className="mt-1 font-mono text-xs font-semibold text-on-surface">
                1. FRAME → 2. FOTO → 3. LATAR → 4. HASIL
              </dd>
            </div>
            <div>
              <dt className="font-headline text-xs text-on-surface-muted">
                LIMIT SESI & GIF
              </dt>
              <dd className="mt-1 font-mono text-xs font-semibold text-on-surface">
                05:00 SESI • 5s COUNT • GIF &lt;= 5.0s
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
