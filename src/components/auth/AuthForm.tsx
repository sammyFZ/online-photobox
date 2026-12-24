"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelWindow } from "@/components/ui/PixelWindow";
import { useToast } from "@/components/ui/ToastProvider";
import { sanitizeNextPath } from "@/lib/history/formatters";
import { EASE_OUT, SPRING_SNAPPY, TRANSITION_UI } from "@/lib/motion/presets";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getOrCreateGuestToken } from "@/stores/guest-token";

export interface AuthFormProps {
  mode: "login" | "register";
}

function mapSupabaseAuthError(rawMessage: string): string {
  const normalized = rawMessage.toLowerCase();
  if (normalized.includes("invalid login credentials")) {
    return "Email atau kata sandi belum cocok. Cek kembali data masukmu.";
  }
  if (normalized.includes("email not confirmed")) {
    return "Email belum dikonfirmasi. Cek kotak masuk atau folder spam kamu.";
  }
  if (normalized.includes("user already registered")) {
    return "Email ini sudah terdaftar. Silakan masuk lewat tab Masuk.";
  }
  if (normalized.includes("password should be at least")) {
    return "Kata sandi minimal 8 karakter agar akunmu tetap aman.";
  }
  if (normalized.includes("next_public_supabase")) {
    return "Konfigurasi Supabase Auth lokal belum diatur pada environment.";
  }
  return rawMessage || "Gagal memproses autentikasi. Silakan coba lagi.";
}

function computePasswordStrength(password: string): {
  level: 0 | 1 | 2 | 3 | 4;
  label: string;
} {
  if (!password) return { level: 0, label: "" };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  const clamped = Math.max(1, Math.min(4, score)) as 1 | 2 | 3 | 4;
  const labels: Record<1 | 2 | 3 | 4, string> = {
    1: "Lemah — tambah panjang minimal 8 karakter",
    2: "Cukup — tambah angka atau huruf besar",
    3: "Bagus — siap digunakan",
    4: "Kuat — keamanan optimal",
  };
  return { level: clamped, label: labels[clamped] };
}

/**
 * Form Autentikasi 16-Bit Arcade untuk `/login` (`13:351`) dan `/register` (`13:438`).
 * Mendukung Google OAuth (`/auth/callback`), Email + Password (min. 8 karakter),
 * serta jalur cepat "Lanjut sebagai Tamu →" tanpa memaksa pembuatan akun.
 */
export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const nextPath = useMemo(
    () => sanitizeNextPath(searchParams.get("next"), "/history"),
    [searchParams],
  );
  const oauthErrorParam = searchParams.get("error");

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  useEffect(() => {
    if (oauthErrorParam === "oauth_callback_failed") {
      setInlineError(
        "Login dengan Google sempat terputus atau dibatalkan. Silakan coba lagi.",
      );
    }
  }, [oauthErrorParam]);

  const passwordStrength = useMemo(
    () => (mode === "register" ? computePasswordStrength(password) : null),
    [mode, password],
  );

  const passwordsMatch =
    mode === "register" &&
    confirmPassword.length > 0 &&
    password === confirmPassword;

  const querySuffix = searchParams.get("next")
    ? `?next=${encodeURIComponent(nextPath)}`
    : "";

  async function handleGoogleAuth() {
    setInlineError(null);
    setInfoNotice(null);
    setOauthLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
        },
      });

      if (error) {
        const message = mapSupabaseAuthError(error.message);
        setInlineError(message);
        toast({
          variant: "error",
          title: "AUTENTIKASI GOOGLE GAGAL",
          description: message,
        });
        setOauthLoading(false);
      }
    } catch (err) {
      const message = mapSupabaseAuthError(
        err instanceof Error ? err.message : "Gagal menghubungkan Google Auth.",
      );
      setInlineError(message);
      toast({
        variant: "error",
        title: "GALAT AUTENTIKASI",
        description: message,
      });
      setOauthLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInlineError(null);
    setInfoNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setInlineError("Masukkan alamat email yang valid (contoh: kamu@email.com).");
      return;
    }

    if (password.length < 8) {
      setInlineError("Kata sandi minimal 8 karakter.");
      return;
    }

    if (mode === "register" && password !== confirmPassword) {
      setInlineError("Konfirmasi kata sandi belum sama dengan kata sandi di atas.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          const message = mapSupabaseAuthError(error.message);
          setInlineError(message);
          toast({
            variant: "error",
            title: "GAGAL MASUK AKUN",
            description: message,
          });
          return;
        }

        toast({
          variant: "success",
          title: "BERHASIL MASUK!",
          description: "Selamat datang kembali di DuoSnap.",
        });
        router.push(nextPath);
        router.refresh();
        return;
      }

      const trimmedName = displayName.trim();
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: trimmedName
            ? {
                display_name: trimmedName,
                full_name: trimmedName,
              }
            : undefined,
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });

      if (error) {
        const message = mapSupabaseAuthError(error.message);
        setInlineError(message);
        toast({
          variant: "error",
          title: "PENDAFTARAN GAGAL",
          description: message,
        });
        return;
      }

      if (data.session) {
        toast({
          variant: "success",
          title: "AKUN BERHASIL DIBUAT!",
          description: "Riwayat photo strip & GIF-mu kini tersimpan 7 hari.",
        });
        router.push(nextPath);
        router.refresh();
      } else {
        setInfoNotice(
          `Link verifikasi sudah dikirim ke ${trimmedEmail}. Cek kotak masukmu lalu masuk ke DuoSnap!`,
        );
        toast({
          variant: "info",
          title: "CEK EMAIL VERIFIKASI",
          description: `Konfirmasi email ${trimmedEmail} untuk mengaktifkan akun.`,
        });
      }
    } catch (err) {
      const message = mapSupabaseAuthError(
        err instanceof Error ? err.message : "Koneksi ke layanan akun gagal.",
      );
      setInlineError(message);
      toast({
        variant: "error",
        title: "GALAT KONEKSI",
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleContinueAsGuest() {
    getOrCreateGuestToken();
    toast({
      variant: "info",
      title: "MODE TAMU AKTIF",
      description: "Langsung pilih frame dan mulai sesi foto tanpa perlu login.",
    });
    router.push("/create");
  }

  const isRegister = mode === "register";

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.32, ease: EASE_OUT }}
      className="w-full max-w-[448px]"
    >
      <PixelWindow
        title={isRegister ? "DUOSNAP_DAFTAR.EXE" : "DUOSNAP_AKUN.EXE"}
        liveLed
        showCursor
        rightSlot={
          <div className="flex shrink-0 items-center gap-1" aria-hidden="true">
            <span className="h-3 w-3 border border-border-strong bg-surface-elevated" />
            <span className="h-3 w-3 border border-border-strong bg-secondary" />
            <span className="h-3 w-3 border border-border-strong bg-primary" />
          </div>
        }
        bodyClassName="bg-surface-elevated p-5 sm:p-6"
      >
        <div className="flex flex-col gap-5">
          {/* Heading & Value Prop */}
          <div className="space-y-1.5">
            <h1 className="font-headline text-[24px] leading-[1.2] font-bold tracking-[-0.01em] text-on-surface sm:text-[28px]">
              {isRegister ? "BUAT AKUN DUOSNAP" : "MASUK KE DUOSNAP"}
            </h1>
            <p className="text-sm leading-relaxed font-medium text-on-surface-muted">
              {isRegister
                ? "Daftar gratis untuk menyimpan riwayat photo strip dan GIF-mu selama 7 hari agar mudah diakses dari HP maupun laptop."
                : "Simpan riwayat photo strip dan GIF-mu selama 7 hari agar mudah diakses dari HP maupun laptop."}
            </p>
          </div>

          {/* Sliding Mode Switcher Tabs (Masuk | Buat Akun) */}
          <nav
            aria-label="Pilih mode akun"
            className="grid grid-cols-2 border-2 border-border-strong bg-surface p-0.5"
          >
            <Link
              href={`/login${querySuffix}`}
              aria-current={!isRegister ? "page" : undefined}
              className="relative flex min-h-[44px] items-center justify-center border-r-2 border-border-strong px-3 py-2 font-headline text-xs font-bold tracking-[0.05em] text-on-surface transition-colors hover:bg-surface-tinted"
            >
              {!isRegister ? (
                <motion.span
                  layoutId="auth-mode-tab-active"
                  transition={SPRING_SNAPPY}
                  aria-hidden="true"
                  className="absolute inset-0 bg-secondary"
                />
              ) : null}
              <span className="relative z-10">Masuk</span>
            </Link>

            <Link
              href={`/register${querySuffix}`}
              aria-current={isRegister ? "page" : undefined}
              className="relative flex min-h-[44px] items-center justify-center px-3 py-2 font-headline text-xs font-bold tracking-[0.05em] text-on-surface transition-colors hover:bg-surface-tinted"
            >
              {isRegister ? (
                <motion.span
                  layoutId="auth-mode-tab-active"
                  transition={SPRING_SNAPPY}
                  aria-hidden="true"
                  className="absolute inset-0 bg-secondary"
                />
              ) : null}
              <span className="relative z-10">Buat Akun</span>
            </Link>
          </nav>

          {/* Inline Error / Info Notice */}
          <AnimatePresence mode="wait">
            {inlineError ? (
              <motion.div
                key="auth-inline-error"
                role="alert"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={TRANSITION_UI}
                className="flex items-start gap-2.5 border-2 border-error bg-error-container p-3"
              >
                <Image
                  src="/icons/pixel/alert.svg"
                  alt=""
                  width={18}
                  height={18}
                  className="mt-0.5 h-[18px] w-[18px] shrink-0"
                />
                <p className="text-xs leading-relaxed font-semibold text-on-surface">
                  {inlineError}
                </p>
              </motion.div>
            ) : infoNotice ? (
              <motion.div
                key="auth-inline-info"
                role="status"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={TRANSITION_UI}
                className="flex items-start gap-2.5 border-2 border-border-strong bg-tertiary-container p-3"
              >
                <Image
                  src="/icons/pixel/check.svg"
                  alt=""
                  width={18}
                  height={18}
                  className="mt-0.5 h-[18px] w-[18px] shrink-0"
                />
                <p className="text-xs leading-relaxed font-semibold text-on-surface">
                  {infoNotice}
                </p>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* Google OAuth Button */}
          <PixelButton
            variant="secondary"
            fullWidth
            loading={oauthLoading}
            onClick={handleGoogleAuth}
          >
            <Image
              src="/icons/pixel/google.svg"
              alt=""
              width={18}
              height={18}
              className="h-[18px] w-[18px] shrink-0"
            />
            <span>
              {oauthLoading
                ? "Mengarahkan ke Google..."
                : isRegister
                  ? "Daftar dengan Google"
                  : "Lanjutkan dengan Google"}
            </span>
          </PixelButton>

          {/* Dashed Divider */}
          <div className="flex items-center gap-2.5" aria-hidden="true">
            <span className="h-0.5 flex-1 border-t-2 border-dashed border-border-subtle" />
            <span className="shrink-0 font-headline text-[11px] font-bold tracking-[0.06em] text-on-surface-muted">
              {isRegister ? "ATAU DAFTAR LEWAT EMAIL" : "ATAU LEWAT EMAIL"}
            </span>
            <span className="h-0.5 flex-1 border-t-2 border-dashed border-border-subtle" />
          </div>

          {/* Email / Password Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            {isRegister ? (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-display-name"
                  className="font-headline text-xs font-bold tracking-[0.05em] text-on-surface"
                >
                  NAMA TAMPILAN{" "}
                  <span className="font-sans text-[11px] font-medium text-on-surface-muted">
                    (opsional)
                  </span>
                </label>
                <input
                  id="auth-display-name"
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Contoh: Sammy"
                  className="min-h-[44px] w-full border-2 border-border-strong bg-surface-elevated px-4 py-2.5 text-sm font-medium text-on-surface transition-colors placeholder:text-on-surface-muted focus:bg-surface"
                />
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="auth-email"
                className="font-headline text-xs font-bold tracking-[0.05em] text-on-surface"
              >
                EMAIL
              </label>
              <div className="relative flex items-center">
                <Image
                  src="/icons/pixel/mail.svg"
                  alt=""
                  width={16}
                  height={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 h-4 w-4 shrink-0"
                />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kamu@email.com"
                  className="min-h-[44px] w-full border-2 border-border-strong bg-surface-elevated py-2.5 pr-4 pl-11 text-sm font-medium text-on-surface transition-colors placeholder:text-on-surface-muted focus:bg-surface"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-password"
                  className="font-headline text-xs font-bold tracking-[0.05em] text-on-surface"
                >
                  KATA SANDI
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="min-h-[32px] cursor-pointer px-1 font-headline text-xs font-bold tracking-[0.06em] text-primary hover:text-primary-hover"
                >
                  {showPassword ? "Sembunyikan" : "Tampilkan"}
                </button>
              </div>
              <input
                id="auth-password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete={isRegister ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className="min-h-[44px] w-full border-2 border-border-strong bg-surface-elevated px-4 py-2.5 text-sm font-medium text-on-surface transition-colors placeholder:text-on-surface-muted focus:bg-surface"
              />

              {/* Subtle 4-Block 16-Bit Password Strength Bar on Register */}
              {isRegister && passwordStrength && passwordStrength.level > 0 ? (
                <div className="space-y-1 pt-0.5">
                  <div className="grid grid-cols-4 gap-1" aria-hidden="true">
                    {[1, 2, 3, 4].map((step) => {
                      const active = step <= passwordStrength.level;
                      const barColor =
                        passwordStrength.level <= 1
                          ? "bg-error"
                          : passwordStrength.level === 2
                            ? "bg-secondary"
                            : "bg-tertiary";
                      return (
                        <span
                          key={step}
                          className={`h-1.5 border border-border-strong transition-colors duration-150 ${
                            active ? barColor : "bg-surface-tinted"
                          }`}
                        />
                      );
                    })}
                  </div>
                  <p className="text-[11px] font-medium text-on-surface-muted">
                    {passwordStrength.label}
                  </p>
                </div>
              ) : null}
            </div>

            {isRegister ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-confirm-password"
                    className="font-headline text-xs font-bold tracking-[0.05em] text-on-surface"
                  >
                    KONFIRMASI KATA SANDI
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="min-h-[32px] cursor-pointer px-1 font-headline text-xs font-bold tracking-[0.06em] text-primary hover:text-primary-hover"
                  >
                    {showConfirmPassword ? "Sembunyikan" : "Tampilkan"}
                  </button>
                </div>
                <input
                  id="auth-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi"
                  className="min-h-[44px] w-full border-2 border-border-strong bg-surface-elevated px-4 py-2.5 text-sm font-medium text-on-surface transition-colors placeholder:text-on-surface-muted focus:bg-surface"
                />
                {confirmPassword.length > 0 ? (
                  <p
                    className={`text-[11px] font-semibold ${
                      passwordsMatch ? "text-tertiary" : "text-error"
                    }`}
                  >
                    {passwordsMatch
                      ? "✓ Kata sandi cocok"
                      : "× Kata sandi belum sama"}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="pt-1">
              <PixelButton
                type="submit"
                variant="primary"
                fullWidth
                loading={submitting}
              >
                {submitting
                  ? isRegister
                    ? "Membuat Akun..."
                    : "Memeriksa Akun..."
                  : isRegister
                    ? "Buat Akun DuoSnap"
                    : "Masuk ke DuoSnap"}
              </PixelButton>
            </div>
          </form>

          {/* Guest Mode Escape Hatch */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-border-strong pt-4">
            <p className="text-xs leading-snug font-medium text-on-surface-muted">
              Mau langsung foto tanpa akun?
            </p>
            <button
              type="button"
              onClick={handleContinueAsGuest}
              className="inline-flex min-h-[44px] cursor-pointer items-center font-headline text-xs font-bold tracking-[0.06em] text-primary underline decoration-2 underline-offset-4 transition-colors hover:text-primary-hover"
            >
              Lanjut sebagai Tamu →
            </button>
          </div>
        </div>
      </PixelWindow>
    </motion.div>
  );
}
