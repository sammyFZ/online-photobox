"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoothStepper } from "@/components/ui/BoothStepper";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelModal } from "@/components/ui/PixelModal";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import type {
  ClaimSessionResponseData,
  SessionDetailResponseData,
} from "@/lib/api/types";
import { getFrameStyleById } from "@/lib/canvas/frame-styles";
import {
  formatShortDateId,
  getExpiryBadgeMeta,
} from "@/lib/history/formatters";
import {
  EASE_OUT,
  TRANSITION_OVERLAY_ENTER,
  TRANSITION_OVERLAY_EXIT,
} from "@/lib/motion/presets";
import {
  buildDownloadFilename,
  buildWhatsAppShareUrl,
  classifySessionError,
  formatDurationSec,
  type ResultMediaFormat,
  type SessionLoadErrorKind,
} from "@/lib/share/session-share";
import { getOrCreateGuestToken } from "@/stores/guest-token";
import { useAuthStore } from "@/stores/useAuthStore";
import { ResultPhotoDeck, type PhotoDeckItem } from "./ResultPhotoDeck";
import { ResultQrModal } from "./ResultQrCard";
import { SessionExpiredState } from "./SessionExpiredState";

export interface SessionResultClientProps {
  sessionId: string;
}

/**
 * Halaman Hasil Foto & Bagikan (`/s/[id]`) — Opsi B: Center Stage & Interactive Photo Deck.
 * - Lepas dari tampilan form 2 kolom generik: foto hasil berdiri di tengah sebagai tumpukan 3 kartu fisik
 *   yang keluar dari slot printer photobox (`ResultPhotoDeck`).
 * - Aksi Unduh kontekstual + Share Tray origin-aware + Modal QR ke HP + Lightbox Zoom penuh.
 * - Menangani `410 Gone` (`TAUTAN_KEDALUWARSA.EXE`) & `404` secara ramah.
 */
export function SessionResultClient({ sessionId }: SessionResultClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const authUser = useAuthStore((state) => state.user);
  const authHydrated = useAuthStore((state) => state.hydrated);
  const initAuth = useAuthStore((state) => state.initAuth);

  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<SessionDetailResponseData | null>(
    null,
  );
  const [errorKind, setErrorKind] = useState<SessionLoadErrorKind | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [activeFormat, setActiveFormat] = useState<ResultMediaFormat>("strip");
  const [downloadingFormat, setDownloadingFormat] =
    useState<ResultMediaFormat | null>(null);
  const [justDownloaded, setJustDownloaded] = useState<ResultMediaFormat | null>(
    null,
  );
  const [shareTrayOpen, setShareTrayOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimedSuccess, setClaimedSuccess] = useState(false);
  const autoClaimTriggeredRef = useRef(false);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setErrorKind(null);
    setErrorMessage(null);

    try {
      const guestToken = getOrCreateGuestToken();
      const headers: HeadersInit = guestToken
        ? { "x-guest-token": guestToken }
        : {};
      const data = await apiFetch<SessionDetailResponseData>(
        `/api/sessions/${encodeURIComponent(sessionId)}`,
        { headers, cache: "no-store" },
      );
      setSession(data);
    } catch (err) {
      setSession(null);
      if (err instanceof ApiClientError) {
        setErrorKind(classifySessionError(err.status, err.code));
        setErrorMessage(err.message);
      } else {
        setErrorKind("error");
        setErrorMessage(
          "Gagal terhubung ke server saat memuat hasil sesi foto.",
        );
      }
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const handleClaimSession = useCallback(async () => {
    if (!session || claiming || claimedSuccess) return;

    if (!authUser) {
      const nextTarget = `/s/${session.id}?claim=1`;
      router.push(`/login?next=${encodeURIComponent(nextTarget)}`);
      return;
    }

    setClaiming(true);
    try {
      const guestToken = getOrCreateGuestToken();
      await apiFetch<ClaimSessionResponseData>(
        `/api/sessions/${encodeURIComponent(session.id)}/claim`,
        {
          method: "POST",
          body: JSON.stringify({ guestToken }),
        },
      );
      setClaimedSuccess(true);
      setSession((prev) =>
        prev ? { ...prev, canClaim: false, isOwner: true } : prev,
      );
      toast({
        variant: "success",
        title: "TERSIMPAN DI RIWAYAT AKUN!",
        description:
          "Strip PNG & Dual-GIF ini kini bisa diakses kembali selama 7 hari dari menu Riwayat.",
      });
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Gagal menyimpan sesi ke riwayat akun.";
      toast({
        variant: "error",
        title: "KLAIM RIWAYAT GAGAL",
        description: message,
      });
    } finally {
      setClaiming(false);
    }
  }, [authUser, claimedSuccess, claiming, router, session, toast]);

  // Auto-claim sekali jika user baru saja kembali dari `/login?next=/s/[id]?claim=1`
  useEffect(() => {
    if (
      autoClaimTriggeredRef.current ||
      !authHydrated ||
      !authUser ||
      !session ||
      !session.canClaim
    ) {
      return;
    }
    if (searchParams.get("claim") === "1") {
      autoClaimTriggeredRef.current = true;
      void handleClaimSession();
    }
  }, [authHydrated, authUser, handleClaimSession, searchParams, session]);

  const frameMeta = useMemo(
    () => (session ? getFrameStyleById(session.frameStyle) : null),
    [session],
  );

  const expiryBadge = useMemo(
    () => (session ? getExpiryBadgeMeta(session.remainingDays) : null),
    [session],
  );

  const preferredShareUrl = session
    ? (session.shortUrl ?? session.shareUrl)
    : "";

  const deckItems: readonly PhotoDeckItem[] = useMemo(() => {
    if (!session) return [];
    return [
      {
        id: "strip",
        label: "STRIP PNG",
        shortLabel: "Strip PNG",
        badge: "HD",
        caption: `Strip PNG Resolusi Penuh • ${session.gridCols}×${session.gridRows} (${session.poseCount} Pose)`,
        url: session.urls.strip,
      },
      {
        id: "highlightGif",
        label: "HIGHLIGHT GIF",
        shortLabel: "Highlight",
        badge: formatDurationSec(session.highlightGifDurationMs),
        caption: `Highlight GIF Berurutan • Durasi ${formatDurationSec(session.highlightGifDurationMs)}`,
        url: session.urls.highlightGif,
      },
      {
        id: "liveStripGif",
        label: "LIVE-STRIP GIF",
        shortLabel: "Live-Strip",
        badge: formatDurationSec(session.liveStripGifDurationMs),
        caption: `Live-Strip GIF Boomerang • Durasi ${formatDurationSec(session.liveStripGifDurationMs)}`,
        url: session.urls.liveStripGif,
      },
    ];
  }, [session]);

  const activeDeckItem = useMemo(
    () => deckItems.find((item) => item.id === activeFormat) ?? deckItems[0],
    [activeFormat, deckItems],
  );

  async function handleDownloadMedia(format: ResultMediaFormat) {
    if (!session || downloadingFormat) return;
    const url =
      format === "strip"
        ? session.urls.strip
        : format === "highlightGif"
          ? session.urls.highlightGif
          : session.urls.liveStripGif;
    const filename = buildDownloadFilename(session.id, format);

    setDownloadingFormat(format);
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

      setJustDownloaded(format);
      window.setTimeout(() => {
        setJustDownloaded((curr) => (curr === format ? null : curr));
      }, 2000);

      toast({
        variant: "success",
        title: "UNDUHAN DIMULAI",
        description: `Menyimpan ${filename} ke perangkatmu.`,
      });
    } catch {
      const fallback = document.createElement("a");
      fallback.href = url;
      fallback.download = filename;
      fallback.target = "_blank";
      fallback.rel = "noopener noreferrer";
      document.body.appendChild(fallback);
      fallback.click();
      fallback.remove();
    } finally {
      setDownloadingFormat(null);
    }
  }

  async function handleCopyShareLink() {
    if (!preferredShareUrl) return;
    try {
      await navigator.clipboard.writeText(preferredShareUrl);
      setCopiedLink(true);
      toast({
        variant: "success",
        title: "TAUTAN DISALIN!",
        description: "Kirimkan ke temanmu lewat chat atau media sosial.",
      });
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      toast({
        variant: "warning",
        title: "SALIN MANUAL",
        description: preferredShareUrl,
      });
    }
  }

  async function handleNativeShare() {
    if (!session) return;
    const shareTitle = `DuoSnap — ${frameMeta?.name ?? "Photo Strip"}`;
    const shareText = `Lihat hasil photobox DuoSnap aku (${session.gridCols}×${session.gridRows})! Aktif 7 hari:`;

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: preferredShareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    await handleCopyShareLink();
  }

  const primaryDownloadLabel = useMemo(() => {
    if (!activeDeckItem) return "Unduh Hasil";
    if (downloadingFormat === activeDeckItem.id) {
      return `Mengunduh ${activeDeckItem.shortLabel}...`;
    }
    if (justDownloaded === activeDeckItem.id) {
      return `Tersimpan (${activeDeckItem.shortLabel})`;
    }
    return `Unduh ${activeDeckItem.label} (${activeDeckItem.badge})`;
  }, [activeDeckItem, downloadingFormat, justDownloaded]);

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-on-surface">
      <Navbar variant="subpage" backLabel="← Beranda" backHref="/" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-3 pb-10 sm:px-6 sm:pt-4">
        {/* Stepper statis — tidak bersaing dengan animasi cetak foto */}
        {!errorKind ? <BoothStepper activeStep={4} className="mb-3" /> : null}

        {loading ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-6">
            <div className="inline-flex items-center gap-2 border-2 border-border-strong bg-surface-elevated px-3.5 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface shadow-pixel-sm">
              <span
                aria-hidden="true"
                className="animate-arcade-led inline-block h-2.5 w-2.5 border border-border-strong bg-tertiary"
              />
              <span>MEMUAT CETAKAN &amp; DUAL-GIF...</span>
            </div>
            <div className="flex h-[320px] w-[260px] flex-col items-center justify-center gap-2 border-2 border-border-strong bg-surface-elevated p-4 text-center shadow-pixel-md">
              <span className="font-mono text-[11px] font-bold text-on-surface-muted">
                DUOSNAP_PRINTER.EXE
              </span>
              <span className="font-mono text-[10px] text-on-surface-muted">
                Mengambil media HD dari penyimpanan...
              </span>
            </div>
            <div className="h-14 w-full border-2 border-border-subtle bg-surface-tinted" />
          </div>
        ) : errorKind || !session ? (
          <SessionExpiredState
            kind={errorKind ?? "not_found"}
            message={errorMessage}
            onRetry={() => void loadSession()}
          />
        ) : (
          <div className="flex flex-col items-center gap-3.5 sm:gap-4">
            {/* 1. Decoration Header: Ringkas, Selebratif & Centered (Fade only) */}
            <motion.header
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.26, ease: EASE_OUT }}
              className="flex flex-col items-center gap-2.5 text-center"
            >
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 border-2 border-border-strong bg-secondary px-2.5 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-on-secondary shadow-pixel-sm sm:text-[11px]">
                  <Image
                    src={
                      session.mode === "duo"
                        ? "/icons/pixel/users-duo.svg"
                        : "/icons/pixel/user-solo.svg"
                    }
                    alt=""
                    width={14}
                    height={14}
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                  />
                  <span>
                    {session.mode === "duo"
                      ? session.roomCode
                        ? `DUO • #${session.roomCode}`
                        : "MODE DUO"
                      : "MODE SOLO"}
                  </span>
                </span>

                {expiryBadge ? (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] sm:text-[11px] ${expiryBadge.className}`}
                  >
                    <Image
                      src="/icons/pixel/clock-7d.svg"
                      alt=""
                      width={14}
                      height={14}
                      aria-hidden="true"
                      className="h-3.5 w-3.5"
                    />
                    <span>{expiryBadge.label}</span>
                  </span>
                ) : null}

                <span className="inline-flex items-center border-2 border-border-strong bg-surface-elevated px-2 py-0.5 font-mono text-[10px] font-bold text-on-surface sm:text-[11px]">
                  {formatShortDateId(session.createdAt)}
                </span>
              </div>

              <h1 className="font-headline text-[22px] leading-tight font-bold tracking-[-0.01em] text-on-surface sm:text-[28px]">
                CETAKAN KAMU SUDAH SIAP!
              </h1>

              <p className="max-w-lg text-xs leading-relaxed font-medium text-on-surface-muted sm:text-sm">
                Pilih kartu samping atau geser untuk melihat{" "}
                <strong className="text-on-surface">Strip PNG</strong> &amp;{" "}
                <strong className="text-on-surface">Dual-GIF</strong>, lalu
                unduh atau bagikan langsung ke temanmu.
              </p>
            </motion.header>

            {/* 2. LEAD: Center Stage Interactive 3-Card Photo Deck */}
            <ResultPhotoDeck
              items={deckItems}
              activeFormat={activeFormat}
              onChangeFormat={setActiveFormat}
              onInspectActive={() => setInspectOpen(true)}
              gridLabel={`${session.gridCols}×${session.gridRows}`}
              frameName={frameMeta?.name ?? session.frameStyle}
            />

            {/* 3. SUPPORT: Unified Arcade Action Dock (Masuk 150ms setelah Lead) */}
            <motion.section
              aria-label="Kontrol unduh dan bagikan hasil"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 10, filter: "blur(3px)" }
              }
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{
                duration: 0.32,
                delay: prefersReducedMotion ? 0 : 0.14,
                ease: EASE_OUT,
              }}
              className="w-full max-w-2xl space-y-3"
            >
              {/* Main Command Bar */}
              <div className="flex flex-col gap-2.5 border-2 border-border-strong bg-surface-elevated p-3 shadow-pixel-md sm:flex-row sm:items-center">
                {/* Primary Contextual Download Button dengan animated icon swap (Jakub) */}
                <PixelButton
                  variant="primary"
                  fullWidth
                  loading={downloadingFormat === activeFormat}
                  onClick={() => void handleDownloadMedia(activeFormat)}
                  className="sm:flex-1"
                >
                  <span className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center">
                    <AnimatePresence mode="wait" initial={false}>
                      {justDownloaded === activeFormat ? (
                        <motion.span
                          key="dl-done"
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, scale: 0.84, filter: "blur(2px)" }
                          }
                          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, scale: 0.84, filter: "blur(2px)" }
                          }
                          transition={{ duration: 0.16, ease: EASE_OUT }}
                          className="inline-flex"
                        >
                          <Image
                            src="/icons/pixel/check.svg"
                            alt=""
                            width={18}
                            height={18}
                            aria-hidden="true"
                            className="h-[18px] w-[18px] brightness-0 invert"
                          />
                        </motion.span>
                      ) : (
                        <motion.span
                          key="dl-idle"
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, scale: 0.84, filter: "blur(2px)" }
                          }
                          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, scale: 0.84, filter: "blur(2px)" }
                          }
                          transition={{ duration: 0.16, ease: EASE_OUT }}
                          className="inline-flex"
                        >
                          <Image
                            src="/icons/pixel/download.svg"
                            alt=""
                            width={18}
                            height={18}
                            aria-hidden="true"
                            className="h-[18px] w-[18px] brightness-0 invert"
                          />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </span>
                  <span>{primaryDownloadLabel}</span>
                </PixelButton>

                {/* Dock Actions: Bagikan & QR ke HP */}
                <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                  <button
                    type="button"
                    aria-expanded={shareTrayOpen}
                    aria-controls="result-share-tray"
                    onClick={() => setShareTrayOpen((prev) => !prev)}
                    className={`btn-arcade inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 px-3.5 py-2 font-headline text-xs font-bold tracking-[0.05em] shadow-pixel-sm ${
                      shareTrayOpen
                        ? "bg-secondary text-on-secondary"
                        : "bg-tertiary-container text-on-surface"
                    }`}
                  >
                    <Image
                      src="/icons/pixel/spark.svg"
                      alt=""
                      width={16}
                      height={16}
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                    />
                    <span>Bagikan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setQrModalOpen(true)}
                    className="btn-arcade inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 bg-secondary px-3.5 py-2 font-headline text-xs font-bold tracking-[0.05em] text-on-secondary shadow-pixel-sm"
                  >
                    <Image
                      src="/icons/pixel/qr.svg"
                      alt=""
                      width={16}
                      height={16}
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                    />
                    <span>QR ke HP</span>
                  </button>
                </div>
              </div>

              {/* Origin-Aware Share & Export Tray (Terbuka mulus saat klik "Bagikan") */}
              <AnimatePresence>
                {shareTrayOpen ? (
                  <motion.div
                    id="result-share-tray"
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            y: -8,
                            scale: 0.98,
                            filter: "blur(2px)",
                          }
                    }
                    animate={{
                      opacity: 1,
                      y: 0,
                      scale: 1,
                      filter: "blur(0px)",
                    }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0, transition: { duration: 0.1 } }
                        : {
                            opacity: 0,
                            y: -6,
                            scale: 0.99,
                            filter: "blur(2px)",
                            transition: TRANSITION_OVERLAY_EXIT,
                          }
                    }
                    transition={TRANSITION_OVERLAY_ENTER}
                    style={{ transformOrigin: "top center" }}
                    className="space-y-3.5 border-2 border-border-strong bg-surface-elevated p-4 shadow-pixel-md"
                  >
                    {/* Baris 1: Copy Link dengan animated copy -> check */}
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="result-share-link"
                        type="text"
                        readOnly
                        value={preferredShareUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label="Tautan bagikan hasil foto"
                        className="min-h-[44px] w-full flex-1 border-2 border-border-strong bg-surface px-3 font-mono text-xs font-semibold text-on-surface focus:outline-2 focus:outline-primary"
                      />
                      <PixelButton
                        variant="secondary"
                        onClick={() => void handleCopyShareLink()}
                        className="shrink-0"
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          {copiedLink ? (
                            <motion.span
                              key="cp-done"
                              initial={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, scale: 0.84, filter: "blur(2px)" }
                              }
                              animate={{
                                opacity: 1,
                                scale: 1,
                                filter: "blur(0px)",
                              }}
                              exit={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, scale: 0.84, filter: "blur(2px)" }
                              }
                              transition={{ duration: 0.14, ease: EASE_OUT }}
                              className="inline-flex"
                            >
                              <Image
                                src="/icons/pixel/check.svg"
                                alt=""
                                width={16}
                                height={16}
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0"
                              />
                            </motion.span>
                          ) : (
                            <motion.span
                              key="cp-idle"
                              initial={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, scale: 0.84, filter: "blur(2px)" }
                              }
                              animate={{
                                opacity: 1,
                                scale: 1,
                                filter: "blur(0px)",
                              }}
                              exit={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, scale: 0.84, filter: "blur(2px)" }
                              }
                              transition={{ duration: 0.14, ease: EASE_OUT }}
                              className="inline-flex"
                            >
                              <Image
                                src="/icons/pixel/copy.svg"
                                alt=""
                                width={16}
                                height={16}
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0"
                              />
                            </motion.span>
                          )}
                        </AnimatePresence>
                        <span>{copiedLink ? "Tersalin!" : "Salin Link"}</span>
                      </PixelButton>
                    </div>

                    {/* Baris 2: Quick Share WhatsApp & Story / Native Share */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <a
                        href={buildWhatsAppShareUrl({
                          shareUrl: preferredShareUrl,
                          mode: session.mode,
                          frameName: frameMeta?.name,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-arcade inline-flex min-h-[44px] items-center justify-center gap-2 bg-tertiary-container px-4 py-2 font-headline text-xs font-bold tracking-[0.05em] text-on-surface shadow-pixel-sm"
                      >
                        <Image
                          src="/icons/pixel/spark.svg"
                          alt=""
                          width={16}
                          height={16}
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                        <span>Bagikan ke WhatsApp</span>
                      </a>

                      <PixelButton
                        variant="secondary"
                        fullWidth
                        onClick={() => void handleNativeShare()}
                      >
                        <Image
                          src="/icons/pixel/spark-star.svg"
                          alt=""
                          width={16}
                          height={16}
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                        <span>Bagikan ke Story / Lainnya</span>
                      </PixelButton>
                    </div>

                    {/* Baris 3: Akses Cepat Unduh Semua 3 Format */}
                    <div className="border-t-2 border-dashed border-border-subtle pt-3">
                      <p className="mb-2 font-headline text-[10px] font-bold tracking-[0.06em] text-on-surface-muted">
                        UNDUH LANGSUNG SEMUA FORMAT:
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {deckItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            disabled={downloadingFormat !== null}
                            onClick={() => void handleDownloadMedia(item.id)}
                            className="btn-arcade inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 bg-surface px-2.5 py-1.5 font-headline text-[10px] font-bold tracking-[0.04em] text-on-surface shadow-pixel-sm disabled:opacity-50"
                          >
                            <Image
                              src={
                                item.id === "strip"
                                  ? "/icons/pixel/download.svg"
                                  : "/icons/pixel/gif-play.svg"
                              }
                              alt=""
                              width={14}
                              height={14}
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0"
                            />
                            <span>
                              {item.shortLabel} ({item.badge})
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              {/* 4. Calm Utility Strip: Claim Riwayat Akun + Foto Lagi */}
              <div className="flex flex-col gap-3 pt-1">
                {session.canClaim || claimedSuccess ? (
                  <div className="flex flex-col gap-2.5 border-2 border-dashed border-border-strong bg-surface-tinted px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center border-2 border-border-strong ${
                          claimedSuccess
                            ? "bg-tertiary-container"
                            : "bg-secondary"
                        }`}
                      >
                        <Image
                          src={
                            claimedSuccess
                              ? "/icons/pixel/check.svg"
                              : "/icons/pixel/history.svg"
                          }
                          alt=""
                          width={16}
                          height={16}
                          aria-hidden="true"
                          className="h-4 w-4"
                        />
                      </span>
                      <p className="text-xs leading-snug font-medium text-on-surface">
                        {claimedSuccess ? (
                          <>
                            <strong className="font-headline text-[11px]">
                              TERSIMPAN DI RIWAYAT AKUN
                            </strong>{" "}
                            — aktif 7 hari di semua perangkat.
                          </>
                        ) : authUser ? (
                          "Tautkan sesi ini ke Riwayat akunmu agar bisa dibuka ulang selama 7 hari."
                        ) : (
                          "Simpan foto & Dual-GIF ini ke Riwayat akun gratis selama 7 hari?"
                        )}
                      </p>
                    </div>

                    {claimedSuccess ? (
                      <PixelButton
                        href="/history"
                        variant="secondary"
                        size="sm"
                        className="shrink-0"
                      >
                        Buka Riwayat →
                      </PixelButton>
                    ) : (
                      <PixelButton
                        variant="accent"
                        size="sm"
                        loading={claiming}
                        onClick={() => void handleClaimSession()}
                        className="shrink-0"
                      >
                        {authUser ? "Simpan ke Riwayat" : "Masuk & Simpan →"}
                      </PixelButton>
                    )}
                  </div>
                ) : null}

                {/* Footer Action Links */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <PixelButton href="/create" variant="secondary" size="sm">
                    <Image
                      src="/icons/pixel/camera.svg"
                      alt=""
                      width={15}
                      height={15}
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span>Foto Lagi (Sesi Baru)</span>
                  </PixelButton>

                  {authUser ? (
                    <PixelButton href="/history" variant="secondary" size="sm">
                      <span>Lihat Semua Riwayat →</span>
                    </PixelButton>
                  ) : null}
                </div>
              </div>
            </motion.section>
          </div>
        )}
      </main>

      {/* Modal QR Code ke HP */}
      {session ? (
        <ResultQrModal
          open={qrModalOpen}
          onClose={() => setQrModalOpen(false)}
          url={preferredShareUrl}
          fileLabel={session.roomCode ?? session.id}
          onCopyLink={() => void handleCopyShareLink()}
          copiedLink={copiedLink}
        />
      ) : null}

      {/* Modal Lightbox Pratinjau Penuh */}
      {session && activeDeckItem ? (
        <PixelModal
          open={inspectOpen}
          title="PRATINJAU_PENUH.EXE"
          onClose={() => setInspectOpen(false)}
        >
          <div className="flex flex-col items-center gap-4">
            <div className="flex max-h-[65dvh] w-full items-center justify-center overflow-hidden border-2 border-border-strong bg-surface p-2 shadow-pixel-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeDeckItem.url}
                alt={activeDeckItem.caption}
                className="max-h-[60dvh] w-auto max-w-full object-contain"
              />
            </div>

            <p className="text-center font-mono text-xs text-on-surface-muted">
              {activeDeckItem.caption}
            </p>

            <div className="flex w-full flex-col gap-2 sm:flex-row">
              <PixelButton
                variant="primary"
                fullWidth
                loading={downloadingFormat === activeFormat}
                onClick={() => void handleDownloadMedia(activeFormat)}
                className="sm:flex-1"
              >
                <Image
                  src="/icons/pixel/download.svg"
                  alt=""
                  width={16}
                  height={16}
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 brightness-0 invert"
                />
                <span>{primaryDownloadLabel}</span>
              </PixelButton>

              <PixelButton
                variant="secondary"
                fullWidth
                onClick={() => setInspectOpen(false)}
                className="sm:w-auto"
              >
                Tutup
              </PixelButton>
            </div>
          </div>
        </PixelModal>
      ) : null}

      <Footer />
    </div>
  );
}
