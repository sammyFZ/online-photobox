import Image from "next/image";
import { HeroJoinForm } from "@/components/landing/HeroJoinForm";
import { HeroIntroMotion, HeroMiniBooth } from "@/components/landing/HeroMiniBooth";
import { InteractiveGuideSteps } from "@/components/landing/InteractiveGuideSteps";
import { InteractiveTicketCard } from "@/components/landing/InteractiveTicketCard";
import { LandingStripShowcase } from "@/components/landing/LandingStripShowcase";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelMarquee } from "@/components/ui/PixelMarquee";
import { PixelReveal } from "@/components/ui/PixelReveal";
import { PixelSectionDivider } from "@/components/ui/PixelSectionDivider";
import { ScrollDepthLayer } from "@/components/ui/ScrollDepthLayer";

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

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-pixel-dots">
      <Navbar variant="landing" />

      <main className="flex-1">
        {/* 1. Hero Section */}
        <section className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-12">
          {/* Kolom Kiri: Value Prop & CTAs */}
          <HeroIntroMotion
            badge={
              <div className="inline-flex items-center gap-2 border-2 border-border-strong bg-tertiary-container px-3 py-2">
                <Image
                  src="/icons/pixel/status-dot.svg"
                  alt=""
                  width={12}
                  height={12}
                  className="h-3 w-3 shrink-0"
                />
                <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
                  16-BIT PHOTOBOX • SOLO &amp; DUO
                </span>
              </div>
            }
            heading={
              <h1 className="font-headline text-3xl leading-[1.15] font-bold tracking-[-0.02em] text-on-surface sm:text-4xl lg:text-4xl">
                PHOTO BOOTH BARENG, WALAU JARAK JAUH
              </h1>
            }
            description={
              <p className="max-w-xl text-base leading-[1.55] font-medium text-on-surface-muted">
                Hapus background kamera otomatis di browser, pilih grid dinamis 1×1 sampai 2×3, dan unduh photo strip PNG plus 2 GIF bergerak hingga 5 detik.
              </p>
            }
            actions={
              <div className="flex w-full flex-wrap items-center gap-4">
                <PixelButton
                  href="/create?mode=duo"
                  variant="primary"
                  className="w-full sm:w-auto"
                >
                  <Image
                    src="/icons/pixel/users-duo.svg"
                    alt=""
                    width={20}
                    height={20}
                    className="h-5 w-5 shrink-0"
                  />
                  <span>Buat Room Duo</span>
                </PixelButton>

                <PixelButton
                  href="/create?mode=solo"
                  variant="secondary"
                  className="w-full sm:w-auto"
                >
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
            }
            joinForm={<HeroJoinForm />}
          />

          {/* Kolom Kanan: Interactive Mini-Photobooth Toy */}
          <div className="lg:col-span-6">
            <HeroMiniBooth />
          </div>
        </section>

        <PixelMarquee />

        {/* 2. Tentang DuoSnap */}
        <section
          id="tentang"
          className="scroll-mt-20 bg-surface-elevated py-12 lg:py-20"
        >
          <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            {/* Kiri: Intro + Tiket 16-Bit Interaktif dengan Scroll Parallax */}
            <PixelReveal variant="slide-left" className="lg:col-span-5">
              <div className="flex flex-col items-start gap-4">
                <div className="inline-flex items-center gap-2 border-2 border-border-strong bg-secondary px-3 py-2">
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

                <h2 className="font-headline text-2xl leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-3xl">
                  TENTANG DUOSNAP
                </h2>

                <p className="text-base leading-[1.55] font-medium text-on-surface-muted">
                  Serunya photobox bareng teman atau pasangan kini bisa dinikmati kapan saja dari rumah—tanpa antre, tanpa biaya mahal.
                </p>

                <ScrollDepthLayer offsetPx={20} tiltDeg={1.4} className="w-full">
                  <InteractiveTicketCard />
                </ScrollDepthLayer>
              </div>
            </PixelReveal>

            {/* Kanan: 3 Poin Bernomor dengan Wave Choreography */}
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
                    delayMs={index === 0 ? 0 : index === 1 ? 85 : 150}
                    className="flex items-start gap-4"
                  >
                    <span
                      className={`pixel-hover-wiggle flex h-11 w-11 shrink-0 items-center justify-center border-2 border-border-strong font-headline text-xl text-on-surface shadow-pixel-sm ${point.badgeBg}`}
                    >
                      {point.num}
                    </span>

                    <div className="space-y-2">
                      <h3 className="font-headline text-lg leading-[1.25] text-on-surface sm:text-xl">
                        {point.title}
                      </h3>
                      <p className="text-sm leading-relaxed font-medium text-on-surface-muted">
                        {point.body}
                      </p>
                      <p className="pt-1 font-headline text-xs font-bold tracking-[0.06em] text-primary">
                        {point.tag}
                      </p>
                    </div>
                  </PixelReveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Transisi Stepped Pixel-Dither (Pengganti Garis Hitam Statis) */}
        <PixelSectionDivider
          fromColor="#FFFFFF"
          toColor="#FFE4EE"
          accentColor="#FF9EC4"
          driftDirection="left"
        />

        {/* 3. Pilihan Strip & Template Interaktif */}
        <section
          id="pilihan-strip"
          className="scroll-mt-20 bg-surface-tinted py-12 lg:py-20"
        >
          <LandingStripShowcase />
        </section>

        {/* Transisi Stepped Pixel-Dither (Pengganti Garis Hitam Statis) */}
        <PixelSectionDivider
          fromColor="#FFE4EE"
          toColor="#FFFFFF"
          accentColor="#FFE066"
          driftDirection="right"
        />

        {/* 4. Panduan Foto di DuoSnap Interaktif */}
        <section
          id="panduan"
          className="scroll-mt-20 bg-surface-elevated py-12 lg:py-20"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 sm:px-6">
            <PixelReveal variant="pop" className="space-y-1">
              <h2 className="font-headline text-2xl leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-3xl">
                PANDUAN FOTO DI DUOSNAP
              </h2>
              <p className="max-w-2xl text-sm leading-relaxed font-medium text-on-surface-muted">
                Klik tiap langkah di bawah untuk melihat panduan singkat agar sesi fotomu bareng teman atau sendiri berjalan lancar tanpa bingung.
              </p>
            </PixelReveal>

            <InteractiveGuideSteps />
          </div>
        </section>
      </main>

      <Footer variant="landing" />
    </div>
  );
}
