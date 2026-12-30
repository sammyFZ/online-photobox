import { getFrameStyleById, type FrameStyleId } from "@/lib/canvas/frame-styles";

const MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const CONTROL_CHAR_REGEX = /[\x00-\x1f\x7f]/;
const DUMMY_ORIGIN = "https://duosnap.invalid";

/**
 * Mencegah open redirect dengan memastikan target `next` adalah path internal aman
 * (termasuk memblokir bypass karakter kontrol seperti %09 / tab WHATWG URL).
 */
export function sanitizeNextPath(raw: string | null | undefined, fallback = "/history"): string {
  if (!raw) return fallback;
  if (CONTROL_CHAR_REGEX.test(raw)) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  try {
    const resolved = new URL(trimmed, DUMMY_ORIGIN);
    if (resolved.origin !== DUMMY_ORIGIN) {
      return fallback;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Membentuk URL `/login?next=<currentUrl>` agar setelah masuk pengguna kembali
 * ke halaman asalnya. Menghindari loop redirect saat berada di `/login` atau `/register`.
 */
export function buildLoginHref(
  pathname: string | null | undefined,
  search?: string | null,
): string {
  if (!pathname) return "/login";
  const cleanPath = pathname.trim();
  if (
    !cleanPath ||
    cleanPath === "/login" ||
    cleanPath === "/register" ||
    cleanPath.startsWith("/login/") ||
    cleanPath.startsWith("/register/")
  ) {
    return "/login";
  }

  let normalizedSearch = "";
  if (search) {
    const trimmedSearch = search.trim();
    if (trimmedSearch && trimmedSearch !== "?") {
      normalizedSearch = trimmedSearch.startsWith("?")
        ? trimmedSearch
        : `?${trimmedSearch}`;
    }
  }

  const safeTarget = sanitizeNextPath(`${cleanPath}${normalizedSearch}`, "/");
  return `/login?next=${encodeURIComponent(safeTarget)}`;
}

/**
 * Memformat tanggal ISO-8601 ke format ringkas Indonesia (mis. "21 Des 2026").
 */
export function formatShortDateId(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "Baru saja";
  }
  const day = date.getDate();
  const month = MONTHS_ID[date.getMonth()] ?? "Jan";
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

export type ExpiryTone = "safe" | "warning" | "urgent";

export interface ExpiryBadgeMeta {
  tone: ExpiryTone;
  label: string;
  subtitleSuffix: string;
  className: string;
}

/**
 * Menentukan warna & label badge sisa masa aktif 7 hari sesuai desain Figma `13:1770`:
 * - >= 5 hari: Mint `#B9F6D8`
 * - 2..4 hari: Kuning `#FFE066`
 * - <= 1 hari: Merah Crimson `#D92638` teks putih + info "Segera hapus besok"
 */
export function getExpiryBadgeMeta(remainingDays: number): ExpiryBadgeMeta {
  const clamped = Math.max(0, Math.floor(remainingDays));

  if (clamped <= 1) {
    return {
      tone: "urgent",
      label: clamped === 0 ? "HARI TERAKHIR" : "SISA 1 HARI",
      subtitleSuffix: "Segera hapus besok",
      className: "border border-border-strong bg-error text-on-error",
    };
  }

  if (clamped <= 4) {
    return {
      tone: "warning",
      label: `SISA ${clamped} HARI`,
      subtitleSuffix: "Strip PNG + Dual GIF",
      className: "border border-border-strong bg-secondary text-on-secondary",
    };
  }

  return {
    tone: "safe",
    label: `SISA ${clamped} HARI`,
    subtitleSuffix: "Strip PNG + Dual GIF",
    className:
      "border border-border-strong bg-tertiary-container text-on-surface",
  };
}

/**
 * Membuat judul kartu riwayat yang konsisten (mis. "CLASSIC PINK 2×2").
 */
export function formatSessionCardTitle(
  frameStyle: FrameStyleId,
  gridCols: number,
  gridRows: number,
): string {
  const frameName = getFrameStyleById(frameStyle).name.toUpperCase();
  return `${frameName} ${gridCols}×${gridRows}`;
}

/**
 * Membuat label header bar kartu riwayat (mis. "#SNAP-7X9K • DUO" atau "SOLO • #V1STGX").
 */
export function formatSessionHeaderLabel(params: {
  id: string;
  roomCode: string | null;
  mode: "solo" | "duo";
}): string {
  const modeLabel = params.mode === "duo" ? "DUO" : "SOLO";
  if (params.roomCode) {
    return `#${params.roomCode.toUpperCase()} • ${modeLabel}`;
  }
  const shortId = params.id.slice(0, 6).toUpperCase();
  return `#${shortId} • ${modeLabel}`;
}
