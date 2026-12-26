"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelModal } from "@/components/ui/PixelModal";
import { PixelSelect, type PixelSelectOption } from "@/components/ui/PixelSelect";
import { PixelWindow } from "@/components/ui/PixelWindow";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import type {
  DeleteSessionResponseData,
  HistoryResponseData,
  HistorySessionItem,
  UserProfile,
} from "@/lib/api/types";
import {
  formatSessionCardTitle,
  formatSessionHeaderLabel,
} from "@/lib/history/formatters";
import { EASE_OUT, SPRING_SNAPPY } from "@/lib/motion/presets";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getOrCreateGuestToken } from "@/stores/guest-token";
import { useAuthStore } from "@/stores/useAuthStore";
import { HistorySessionCard } from "./HistorySessionCard";
import {
  HistoryEmptyState,
  HistorySkeletonGrid,
} from "./HistoryStates";

type ModeFilter = "all" | "duo" | "solo";
type ViewStatus = "loading" | "unauthenticated" | "ready" | "error";

const PAGE_LIMIT = 12;

const MODE_FILTER_OPTIONS: readonly PixelSelectOption<ModeFilter>[] = [
  { value: "all", label: "Semua Mode", swatchHex: "#FF9EC4" },
  { value: "duo", label: "Mode Duo", swatchHex: "#FFE066", badge: "2P" },
  { value: "solo", label: "Mode Solo", swatchHex: "#B9F6D8", badge: "1P" },
] as const;

/**
 * Halaman Dashboard Riwayat 7 Hari (`/history` — Figma `13:1770` + UX Kit `13:1505`).
 * Terintegrasi penuh dengan `GET /api/history` dan `DELETE /api/sessions/[id]`.
 */
export function HistoryClient() {
  const router = useRouter();
  const { toast } = useToast();

  const [status, setStatus] = useState<ViewStatus>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<HistorySessionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(1);
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");

  const [pendingDelete, setPendingDelete] = useState<HistorySessionItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const loadHistory = useCallback(
    async (targetPage: number, targetMode: ModeFilter) => {
      setStatus("loading");
      setErrorMessage(null);

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(PAGE_LIMIT),
          mode: targetMode,
        });
        const data = await apiFetch<HistoryResponseData>(
          `/api/history?${params.toString()}`,
        );

        setUser(data.user);
        setSessions(data.sessions);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
        setStatus("ready");
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.status === 401 || err.code === "UNAUTHORIZED") {
            setStatus("unauthenticated");
            return;
          }

          // Jika endpoint `/api/history` belum ter-merge di dev lokal (404), cek sesi Supabase client
          if (err.status === 404) {
            try {
              const supabase = createSupabaseBrowserClient();
              const {
                data: { user: authUser },
              } = await supabase.auth.getUser();
              if (!authUser) {
                setStatus("unauthenticated");
                return;
              }
              setUser({
                id: authUser.id,
                email: authUser.email ?? "",
                displayName:
                  (authUser.user_metadata?.display_name as string | undefined) ??
                  (authUser.user_metadata?.full_name as string | undefined) ??
                  null,
                avatarUrl:
                  (authUser.user_metadata?.avatar_url as string | undefined) ??
                  null,
              });
              setSessions([]);
              setTotal(0);
              setTotalPages(0);
              setStatus("ready");
              return;
            } catch {
              setStatus("unauthenticated");
              return;
            }
          }

          setErrorMessage(err.message);
          setStatus("error");
          return;
        }

        setErrorMessage("Tidak dapat memuat riwayat sesi. Periksa koneksimu lalu coba lagi.");
        setStatus("error");
      }
    },
    [],
  );

  useEffect(() => {
    void loadHistory(page, modeFilter);
  }, [loadHistory, page, modeFilter]);

  // Jika user langsung mengetik URL /history tanpa login, arahkan ke /login (tidak membuka panel riwayat)
  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login?next=%2Fhistory");
    }
  }, [status, router]);

  const userHandle = useMemo(() => {
    if (!user) return "AKUN";
    const raw = user.displayName?.trim() || user.email.split("@")[0] || "AKUN";
    return raw.replace(/\s+/g, "").toUpperCase();
  }, [user]);

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const guestToken = getOrCreateGuestToken();
      await apiFetch<DeleteSessionResponseData>(
        `/api/sessions/${encodeURIComponent(pendingDelete.id)}`,
        {
          method: "DELETE",
          headers: guestToken ? { "x-guest-token": guestToken } : undefined,
        },
      );

      const deletedLabel = formatSessionHeaderLabel({
        id: pendingDelete.id,
        roomCode: pendingDelete.roomCode,
        mode: pendingDelete.mode,
      });

      setSessions((prev) => prev.filter((item) => item.id !== pendingDelete.id));
      setTotal((prev) => Math.max(0, prev - 1));
      setPendingDelete(null);

      toast({
        variant: "success",
        title: "SESI DIHAPUS PERMANEN",
        description: `${deletedLabel} beserta file PNG & Dual-GIF telah dihapus.`,
      });
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Gagal menghapus sesi foto. Coba lagi sebentar.";
      toast({
        variant: "error",
        title: "GAGAL MENGHAPUS SESI",
        description: message,
      });
    } finally {
      setDeleting(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      useAuthStore.getState().clearUser();
      toast({
        variant: "info",
        title: "BERHASIL KELUAR",
        description: "Kamu sekarang kembali ke mode tamu.",
      });
      router.push("/");
      router.refresh();
    } catch {
      toast({
        variant: "error",
        title: "GAGAL KELUAR AKUN",
        description: "Silakan muat ulang halaman dan coba lagi.",
      });
    } finally {
      setSigningOut(false);
    }
  }

  if (status === "unauthenticated") {
    return (
      <div className="mx-auto flex min-h-[55vh] w-full max-w-6xl items-center justify-center px-4 py-12 sm:px-6">
        <div className="border-2 border-border-strong bg-surface-elevated px-6 py-4 shadow-pixel-md">
          <p className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
            MENGARAHKAN KE HALAMAN MASUK...
          </p>
        </div>
      </div>
    );
  }

  if (status === "loading") {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 py-8 sm:px-6 lg:gap-8 lg:py-10">
        <HistorySkeletonGrid />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 py-8 sm:px-6 lg:gap-8 lg:py-10">
      {/* Page Heading & Active Account Badge */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        className="flex flex-col items-start justify-between gap-5 border-b-2 border-dashed border-border-subtle pb-6 lg:flex-row lg:items-end"
      >
        <div className="max-w-2xl space-y-2">
          <span className="inline-block border-2 border-border-strong bg-tertiary-container px-2.5 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-surface">
            PENYIMPANAN AKUN • AKTIF 7 HARI
          </span>
          <h1 className="font-headline text-[24px] leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-[28px]">
            RIWAYAT PHOTO STRIP &amp; GIF
          </h1>
          <p className="text-sm leading-relaxed font-medium text-on-surface-muted">
            Semua hasil photobooth tersimpan otomatis selama 7 hari di akunmu sebelum dihapus permanen demi privasi.
          </p>
        </div>

        {/* Logged-in Account Badge + Sign Out */}
        {status === "ready" && user ? (
          <div className="flex w-full flex-col items-start gap-1.5 sm:w-auto sm:items-end">
            <span className="font-headline text-xs font-bold tracking-[0.06em] text-on-surface-muted">
              AKUN AKTIF:
            </span>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="inline-flex min-h-[44px] flex-1 items-center gap-2 border-2 border-border-strong bg-secondary px-3.5 py-2 shadow-pixel-sm sm:flex-initial">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 shrink-0 border border-border-strong bg-tertiary"
                />
                <span className="truncate font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
                  @{userHandle}
                </span>
              </div>
              <PixelButton
                variant="secondary"
                size="sm"
                loading={signingOut}
                onClick={handleSignOut}
              >
                {signingOut ? "..." : "Keluar"}
              </PixelButton>
            </div>
          </div>
        ) : null}
      </motion.div>

      {/* Main Content Area by Status */}
      {status === "error" ? (
        <div className="mx-auto w-full max-w-lg py-6">
          <PixelWindow title="GALAT_RIWAYAT.EXE">
            <div className="flex flex-col items-center gap-4 text-center">
              <Image
                src="/icons/pixel/alert.svg"
                alt=""
                width={36}
                height={36}
                className="h-9 w-9"
              />
              <div className="space-y-1">
                <h2 className="font-headline text-lg font-bold text-on-surface">
                  GAGAL MEMUAT RIWAYAT
                </h2>
                <p className="text-sm font-medium text-on-surface-muted">
                  {errorMessage}
                </p>
              </div>
              <PixelButton
                variant="primary"
                onClick={() => void loadHistory(page, modeFilter)}
              >
                Coba Muat Ulang
              </PixelButton>
            </div>
          </PixelWindow>
        </div>
      ) : (
        <>
          {/* Storage Summary + Mode Filter Bar */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, delay: 0.05, ease: EASE_OUT }}
            aria-label="Ringkasan penyimpanan dan filter"
            className="flex flex-col items-start justify-between gap-4 border-2 border-border-strong bg-surface-elevated p-4 shadow-pixel-sm lg:flex-row lg:items-center"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 border-2 border-border-strong bg-secondary px-2.5 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary">
                <Image
                  src="/icons/pixel/clock-7d.svg"
                  alt=""
                  width={14}
                  height={14}
                  className="h-3.5 w-3.5 shrink-0"
                />
                {total} SESI TERSIMPAN
              </span>
              <p className="text-xs font-medium text-on-surface-muted">
                Unduh strip PNG dan animasi GIF sebelum masa aktif 7 hari berakhir.
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2.5 lg:w-auto">
              <PixelSelect
                id="history-mode-filter"
                ariaLabel="Filter mode sesi riwayat"
                value={modeFilter}
                options={MODE_FILTER_OPTIONS}
                onChange={(nextMode) => {
                  setModeFilter(nextMode);
                  setPage(1);
                }}
                className="min-w-[172px] flex-1 sm:flex-initial"
              />

              <PixelButton
                href="/create"
                variant="primary"
                size="sm"
                className="w-full shrink-0 sm:w-auto"
              >
                + Buat Room Baru
              </PixelButton>
            </div>
          </motion.section>

          {/* Session Cards Grid or Empty State */}
          {sessions.length === 0 ? (
            <HistoryEmptyState
              filteredMode={modeFilter}
              onResetFilter={() => {
                setModeFilter("all");
                setPage(1);
              }}
            />
          ) : (
            <section aria-label="Daftar riwayat sesi 7 hari">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                <AnimatePresence mode="popLayout">
                  {sessions.map((session) => (
                    <HistorySessionCard
                      key={session.id}
                      session={session}
                      onRequestDelete={setPendingDelete}
                    />
                  ))}
                </AnimatePresence>
              </div>

              {/* Arcade Stage Pagination */}
              {totalPages > 1 ? (
                <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-2 border-border-strong bg-surface-elevated px-4 py-3 shadow-pixel-sm">
                  <div
                    role="navigation"
                    aria-label="Halaman riwayat"
                    className="flex flex-wrap items-center gap-1"
                  >
                    {Array.from({ length: totalPages }, (_, idx) => {
                      const num = idx + 1;
                      const isCurrent = num === page;
                      return (
                        <button
                          key={num}
                          type="button"
                          aria-current={isCurrent ? "page" : undefined}
                          onClick={() => setPage(num)}
                          className="relative inline-flex h-9 min-w-[36px] cursor-pointer items-center justify-center border-2 border-border-strong bg-surface font-mono text-xs font-semibold text-on-surface"
                        >
                          {isCurrent ? (
                            <motion.span
                              layoutId="history-page-active"
                              transition={SPRING_SNAPPY}
                              aria-hidden="true"
                              className="absolute inset-0 bg-secondary"
                            />
                          ) : null}
                          <span className="relative z-10">{num}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                      className="btn-arcade min-h-[44px] bg-surface-elevated px-3 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface disabled:opacity-40"
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() =>
                        setPage((prev) => Math.min(totalPages, prev + 1))
                      }
                      className="btn-arcade min-h-[44px] bg-surface-elevated px-3 py-1.5 font-headline text-xs font-bold tracking-[0.06em] text-on-surface disabled:opacity-40"
                    >
                      Next →
                    </button>
                  </div>
                </div>
              ) : null}
            </section>
          )}
        </>
      )}

      {/* Destructive Confirmation Modal (Figma 13:1505 Modal 2) */}
      <PixelModal
        open={pendingDelete !== null}
        title="HAPUS_SESI.EXE"
        onClose={() => {
          if (!deleting) setPendingDelete(null);
        }}
      >
        {pendingDelete ? (
          <div className="flex flex-col gap-5">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-border-strong bg-error-container">
                <Image
                  src="/icons/pixel/trash.svg"
                  alt=""
                  width={22}
                  height={22}
                  className="h-[22px] w-[22px]"
                />
              </span>
              <div className="space-y-1">
                <h2 className="font-headline text-base font-bold text-on-surface">
                  HAPUS SESI INI PERMANEN?
                </h2>
                <p className="text-sm leading-relaxed font-medium text-on-surface-muted">
                  Sesi{" "}
                  <strong className="font-bold text-on-surface">
                    {formatSessionHeaderLabel({
                      id: pendingDelete.id,
                      roomCode: pendingDelete.roomCode,
                      mode: pendingDelete.mode,
                    })}
                  </strong>{" "}
                  (
                  {formatSessionCardTitle(
                    pendingDelete.frameStyle,
                    pendingDelete.gridCols,
                    pendingDelete.gridRows,
                  )}
                  ) beserta file <code>strip.png</code>,{" "}
                  <code>highlight.gif</code>, dan <code>live-strip.gif</code>{" "}
                  akan dihapus permanen dan tautannya tidak bisa dibuka lagi.
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t-2 border-dashed border-border-subtle pt-4 sm:flex-row sm:justify-end">
              <PixelButton
                variant="secondary"
                size="sm"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
              >
                Batal
              </PixelButton>
              <PixelButton
                variant="danger"
                size="sm"
                loading={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? "Menghapus..." : "Ya, Hapus Permanen"}
              </PixelButton>
            </div>
          </div>
        ) : null}
      </PixelModal>
    </div>
  );
}
