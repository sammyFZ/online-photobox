/**
 * Helper murni untuk Halaman Hasil & Bagikan (`/s/[id]`).
 * Dipisah agar 100% mudah di-unit-test di Vitest.
 */

export type ResultMediaFormat = "strip" | "highlightGif" | "liveStripGif";

export type SessionLoadErrorKind = "expired" | "not_found" | "error";

/**
 * Memformat durasi milidetik Dual-GIF menjadi teks ringkas detik (mis. 4800 -> "4.8s").
 */
export function formatDurationSec(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return "0.0s";
  }
  return `${(durationMs / 1000).toFixed(1)}s`;
}

/**
 * Menghasilkan nama file unduhan bersih & konsisten untuk ketiga media hasil.
 */
export function buildDownloadFilename(
  sessionId: string,
  format: ResultMediaFormat,
): string {
  const safeId = sessionId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 12) || "foto";
  switch (format) {
    case "strip":
      return `duosnap-${safeId}-strip.png`;
    case "highlightGif":
      return `duosnap-${safeId}-highlight.gif`;
    case "liveStripGif":
      return `duosnap-${safeId}-live-strip.gif`;
  }
}

/**
 * Membentuk URL berbagi WhatsApp (`https://wa.me/?text=...`) yang membawa pesan ramah + tautan hasil.
 */
export function buildWhatsAppShareUrl(params: {
  shareUrl: string;
  mode: "solo" | "duo";
  frameName?: string;
}): string {
  const modeText =
    params.mode === "duo"
      ? "photo strip & GIF DuoSnap bareng teman"
      : "photo strip & GIF DuoSnap";
  const framePart = params.frameName ? ` (${params.frameName})` : "";
  const message = `Lihat hasil ${modeText}${framePart} aku di sini! Aktif 7 hari: ${params.shareUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/**
 * Memetakan status HTTP / ApiErrorCode dari `GET /api/sessions/[id]` ke state UI yang tepat.
 */
export function classifySessionError(
  status: number,
  code?: string,
): SessionLoadErrorKind {
  if (status === 410 || code === "SESSION_EXPIRED") {
    return "expired";
  }
  if (status === 404 || status === 400 || code === "NOT_FOUND" || code === "VALIDATION_ERROR") {
    return "not_found";
  }
  return "error";
}
