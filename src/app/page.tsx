import Image from "next/image";
import { HeroJoinForm } from "@/components/landing/HeroJoinForm";
import { LandingStripShowcase } from "@/components/landing/LandingStripShowcase";
import { StripPreview } from "@/components/studio/StripPreview";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelMarquee } from "@/components/ui/PixelMarquee";
import { PixelReveal } from "@/components/ui/PixelReveal";
import { PixelWindow } from "@/components/ui/PixelWindow";

const ABOUT_POINTS = [
  {
    num: "01",
    badgeBg: "bg-secondary",
    title: "Foto Bareng Meski Lagi Jauh",
    body: "Tidak perlu ketemu langsung atau antre di photobox mal. Cukup bagikan tautan ke teman atau pasangan untuk pose dalam satu frame yang sama, atau abadikan momen sendiri lewat mode Solo.",
    tag: "» DEKAT DENGAN SIAPA SAJA • KAPAN SAJA",
  },
  {
    num: "02",
    badgeBg: "bg-primary-container",
    title: "Langsung Main Tanpa Ribet Daftar",
    body: "Buka dari HP atau laptop dan langsung foto sebagai tamu tanpa perlu mengunduh aplikasi atau membuat akun. Login hanya opsional kalau kamu ingin menyimpan riwayat strip di berbagai perangkat.",
    tag: "» CEPAT • RINGAN • BEBAS RIBET",
  },
  {
    num: "03",
    badgeBg: "bg-tertiary-container",
    title: "Hasil Siap Share & Privasi Terjaga 7 Hari",
    body: "Langsung bawa pulang foto strip dan GIF seru yang siap dibagikan lewat link atau QR Code. Setelah 7 hari, seluruh hasil foto otomatis terhapus permanen sehingga privasimu tetap aman.",
    tag: "» SIAP UNGGAH • PRIVASI AMAN 7 HARI",
  },
] as const;

const GUIDE_STEPS = [
  {
    num: "01",
    badgeBg: "bg-secondary",
    title: "Pilih Mode & Frame",
    bullets: [
      <>
        Pilih mode <strong className="font-bold">Solo</strong> atau bareng teman jarak jauh (<strong className="font-bold">Duo</strong>).
      </>,
      <>
        Tentukan grid (<strong className="font-bold">1×1–2×3</strong>) dan gaya bingkai favoritmu.
      </>,
      <>
        Salin <strong className="font-bold">link undangan</strong> atau <strong className="font-bold">kode room</strong> untuk temanmu.
      </>,
    ],
  },
  {
    num: "02",
    badgeBg: "bg-primary-container",
    title: "Siapkan Kamera",
    bullets: [
      "Izinkan akses kamera saat diminta oleh browser HP atau laptop.",
      "Pastikan pencahayaan cukup terang agar wajah terlihat jelas.",
      <>
        Atur posisi, <em className="italic">zoom</em>, atau <em className="italic">mirror</em> hingga pas di frame.
      </>,
    ],
  },
  {
    num: "03",
    badgeBg: "bg-tertiary-container",
    title: "Hitungan & Pose",
    bullets: [
      <>
        Tekan <strong className="font-bold">Mulai Foto</strong> saat semua sudah siap berpose.
      </>,
      <>
        Ikuti hitungan mundur <strong className="font-bold">3-2-1</strong> di tiap kotak grid.
      </>,
      <>
        Kurang puas? Kamu bisa langsung <em className="italic">retake</em> sebelum disimpan.
      </>,
    ],
  },
  {
    num: "04",
    badgeBg: "bg-secondary",
    title: "Simpan & Bagikan",
    bullets: [
      <>
        Unduh <strong className="font-bold">Photo Strip (PNG)</strong> dan <strong className="font-bold">2 GIF</strong> ke perangkatmu.
      </>,
      <>
        Bagikan ke teman lewat <strong className="font-bold">link galeri</strong> atau <strong className="font-bold">QR Code</strong>.
      </>,
      <>
        Simpan hasilnya sebelum masa aktif <strong className="font-bold">7 hari</strong> berakhir.
      </>,
    ],
  },
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-pixel-dots">
      <Navbar variant="landing" />

      <main className="flex-1">
        {/* 1. Hero Section */}
        <section className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-12">
          {/* Kolom Kiri: Value Prop & CTAs */}
          <div className="flex flex-col items-start gap-5 lg:col-span-6">
            <div className="animate-pixel-pop inline-flex items-center gap-1.5 border-2 border-border-strong bg-tertiary-container px-2.5 py-1.5">
              <Image
                src="/icons/pixel/status-dot.svg"
                alt=""
                width={12}
                height={12}
                className="animate-pixel-blink h-3 w-3 shrink-0"
              />
              <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                16-BIT PHOTOBOX • SOLO &amp; DUO
              </span>
            </div>

            <h1
              style={{ animationDelay: "100ms" }}
              className="animate-pixel-pop font-headline text-[28px] leading-[1.15] font-bold tracking-[-0.02em] text-on-surface sm:text-[36px] lg:text-[40px]"
            >
              PHOTO BOOTH BARENG, WALAU JARAK JAUH
            </h1>

            <p
              style={{ animationDelay: "200ms" }}
              className="animate-pixel-pop max-w-xl text-base leading-[1.55] font-medium text-on-surface-muted"
            >
              Hapus background kamera otomatis di browser, pilih grid dinamis 1×1 sampai 2×3, dan unduh photo strip PNG plus 2 GIF bergerak hingga 5 detik.
            </p>

            <div
              style={{ animationDelay: "300ms" }}
              className="animate-pixel-pop flex w-full flex-wrap items-center gap-4"
            >
              <PixelButton href="/create?mode=duo" variant="primary">
                <Image
                  src="/icons/pixel/users-duo.svg"
                  alt=""
                  width={20}
                  height={20}
                  className="h-5 w-5 shrink-0"
                />
                <span>Buat Room Duo</span>
              </PixelButton>

              <PixelButton href="/create?mode=solo" variant="secondary">
                <Image
                  src="/icons/pixel/user-solo.svg"
                  alt=""
                  width={20}
                  height={20}
                  className="h-5 w-5 shrink-0"
                />
                <span>Coba Mode Solo</span>
              </PixelButton>
            </div>

            <div style={{ animationDelay: "400ms" }} className="animate-pixel-pop w-full">
              <HeroJoinForm />
            </div>
          </div>

          {/* Kolom Kanan: Checkered Mat + Retro Window Preview */}
          <div
            style={{ animationDelay: "180ms" }}
            className="animate-pixel-pop lg:col-span-6"
          >
            <div className="bg-pixel-checker relative overflow-hidden border-2 border-border-strong p-4 sm:p-6">
              <Image
                src="/icons/pixel/spark-star.svg"
                alt=""
                width={18}
                height={18}
                aria-hidden="true"
                className="animate-pixel-swirl-spin pointer-events-none absolute top-2 right-2 z-10 h-[18px] w-[18px]"
              />
              <Image
                src="/icons/pixel/spark-star.svg"
                alt=""
                width={18}
                height={18}
                aria-hidden="true"
                style={{ animationDirection: "reverse" }}
                className="animate-pixel-swirl-spin pointer-events-none absolute bottom-2 left-2 z-10 h-[18px] w-[18px]"
              />
              <PixelWindow
                title="DUOSNAP_PREVIEW.EXE"
                showCursor
                className="animate-pixel-float pixel-card-lift"
                bodyClassName="bg-surface-tinted p-4"
              >
                <div className="flex flex-col items-center gap-4">
                  <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 border-2 border-border-strong bg-tertiary-container px-2.5 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                      <Image
                        src="/icons/pixel/status-dot.svg"
                        alt=""
                        width={12}
                        height={12}
                        className="animate-pixel-blink h-3 w-3 shrink-0"
                      />
                      LIVE • DUO 2/2
                    </span>

                    <span className="inline-flex items-center gap-1.5 border-2 border-border-strong bg-secondary px-2.5 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
                      <Image
                        src="/icons/pixel/gif-play.svg"
                        alt=""
                        width={12}
                        height={12}
                        className="h-3 w-3 shrink-0"
                      />
                      5s LIVE GIF
                    </span>
                  </div>

                  <StripPreview
                    gridCols={2}
                    gridRows={2}
                    frameStyle="classic-pink"
                    mode="photos"
                    footerLeft="DUOSNAP • 21.12.2026"
                    footerRight="2×2 GRID"
                    spotlightLoop
                    className="max-w-none shadow-none"
                  />
                </div>
              </PixelWindow>
            </div>
          </div>
        </section>

        <PixelMarquee />

        {/* 2. Tentang DuoSnap */}
        <section
          id="tentang"
          className="bg-surface-elevated py-12 lg:py-20"
        >
          <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            {/* Kiri: Intro + Tiket 16-Bit */}
            <PixelReveal variant="slide-left" className="lg:col-span-5">
              <div className="flex flex-col items-start gap-4">
                <div className="inline-flex items-center gap-1.5 border-2 border-border-strong bg-secondary px-2.5 py-1.5">
                  <Image
                    src="/icons/pixel/spark-star.svg"
                    alt=""
                    width={14}
                    height={14}
                    className="h-3.5 w-3.5 shrink-0"
                  />
                  <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
                    KENALAN SAMA DUOSNAP
                  </span>
                </div>

                <h2 className="font-headline text-[24px] leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-[28px]">
                  TENTANG DUOSNAP
                </h2>

                <p className="text-base leading-[1.55] font-medium text-on-surface-muted">
                  Serunya photobox bareng teman atau pasangan kini bisa dinikmati kapan saja dari rumah—tanpa antre, tanpa biaya mahal.
                </p>

                {/* Retro Photobooth Ticket Stub */}
                <div className="pixel-card-lift mt-1 w-full border-2 border-border-strong bg-surface-tinted shadow-pixel-md">
                  <div className="flex items-center justify-between gap-2 border-b-2 border-border-strong bg-primary px-4 py-2 text-on-primary">
                    <span className="font-headline text-xs font-bold tracking-[0.06em]">
                      TIKET PHOTOBOX • SOLO &amp; DUO
                    </span>
                    <Image
                      src="/icons/pixel/ticket-camera.svg"
                      alt=""
                      width={16}
                      height={16}
                      className="h-4 w-4 shrink-0"
                    />
                  </div>

                  <div className="space-y-2.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-border-subtle pb-1.5">
                      <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
                        MODE
                      </span>
                      <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                        DUO JARAK JAUH &amp; SOLO
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-border-subtle pb-1.5">
                      <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
                        AKSES
                      </span>
                      <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                        TANPA INSTAL &amp; GRATIS
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                      <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
                        PRIVASI
                      </span>
                      <span className="font-headline text-xs font-bold tracking-[0.06em] text-primary">
                        TERHAPUS OTOMATIS 7 HARI
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t-2 border-dashed border-border-strong pt-2">
                      <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
                        #DUO-2026-SNAP
                      </span>
                      <span className="border-2 border-border-strong bg-tertiary-container px-2 py-0.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                        READY
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </PixelReveal>

            {/* Kanan: 3 Poin Bernomor */}
            <ol className="flex flex-col lg:col-span-7">
              {ABOUT_POINTS.map((point, index) => (
                <li
                  key={point.num}
                  className={`${
                    index > 0
                      ? "border-t-2 border-dashed border-border-subtle pt-6"
                      : ""
                  } ${index < ABOUT_POINTS.length - 1 ? "pb-6" : ""}`}
                >
                  <PixelReveal
                    variant="slide-right"
                    delayMs={index * 120}
                    className="flex items-start gap-4"
                  >
                    <span
                      className={`pixel-hover-wiggle flex h-11 w-11 shrink-0 items-center justify-center border-2 border-border-strong font-headline text-[20px] text-on-surface shadow-pixel-sm ${point.badgeBg}`}
                    >
                      {point.num}
                    </span>

                    <div className="space-y-1.5">
                      <h3 className="font-headline text-[18px] leading-[1.25] text-on-surface sm:text-[20px]">
                        {point.title}
                      </h3>
                      <p className="text-sm leading-relaxed font-medium text-on-surface-muted">
                        {point.body}
                      </p>
                      <p className="pt-0.5 font-headline text-xs font-bold tracking-[0.06em] text-primary">
                        {point.tag}
                      </p>
                    </div>
                  </PixelReveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 3. Pilihan Strip & Template Interaktif */}
        <section
          id="pilihan-strip"
          className="border-t-2 border-border-strong bg-surface-tinted py-12 lg:py-14"
        >
          <LandingStripShowcase />
        </section>

        {/* 4. Panduan Foto di DuoSnap */}
        <section
          id="panduan"
          className="border-t-2 border-border-strong bg-surface-elevated py-12 lg:py-14"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 sm:px-6">
            <PixelReveal variant="pop" className="space-y-1">
              <h2 className="font-headline text-[24px] leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-[28px]">
                PANDUAN FOTO DI DUOSNAP
              </h2>
              <p className="max-w-2xl text-sm font-medium leading-relaxed text-on-surface-muted">
                Ikuti 4 langkah singkat ini agar sesi fotomu bareng teman atau sendiri berjalan lancar tanpa bingung.
              </p>
            </PixelReveal>

            <ol className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {GUIDE_STEPS.map((step, index) => (
                <li key={step.num}>
                  <PixelReveal
                    variant="swirl"
                    delayMs={index * 100}
                    className="flex flex-col gap-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`pixel-hover-wiggle flex h-11 w-11 shrink-0 items-center justify-center border-2 border-border-strong font-headline text-[20px] text-on-surface shadow-pixel-sm ${step.badgeBg}`}
                      >
                        {step.num}
                      </span>
                      {index < GUIDE_STEPS.length - 1 ? (
                        <div
                          aria-hidden="true"
                          className="hidden h-0.5 flex-1 border-t-2 border-dashed border-border-subtle lg:block"
                        />
                      ) : null}
                    </div>

                    <h3 className="font-headline text-[20px] leading-[1.25] text-on-surface">
                      {step.title}
                    </h3>

                    <ul className="space-y-1.5">
                      {step.bullets.map((bullet, bulletIdx) => (
                        <li
                          key={bulletIdx}
                          className="flex items-start gap-1.5 text-sm leading-relaxed font-medium text-on-surface-muted"
                        >
                          <span
                            aria-hidden="true"
                            className="pt-0.5 font-headline text-xs font-bold text-primary"
                          >
                            ›
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </PixelReveal>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <Footer variant="landing" />
    </div>
  );
}
