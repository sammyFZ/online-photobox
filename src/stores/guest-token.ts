export const GUEST_TOKEN_STORAGE_KEY = "duosnap_guest_token";
export const GUEST_TOKEN_COOKIE_NAME = "duosnap_guest_token";
const GUEST_TOKEN_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 hari

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const rawValue = trimmed.slice(prefix.length);
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

function writeGuestTokenCookie(token: string): void {
  if (typeof document === "undefined") return;
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${GUEST_TOKEN_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${GUEST_TOKEN_MAX_AGE_SEC}; SameSite=Lax${secureFlag}`;
}

function isValidTokenLength(value: string | null): value is string {
  return typeof value === "string" && value.length >= 8 && value.length <= 64;
}

function generateUuidV4(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  // Fallback RFC4122 v4 untuk browser lama
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

/**
 * Mengambil guestToken dari localStorage/cookie atau membuat UUIDv4 baru
 * lalu menyinkronkannya ke localStorage dan cookie `duosnap_guest_token`.
 */
export function getOrCreateGuestToken(): string {
  if (typeof window === "undefined") {
    return "";
  }

  let existing: string | null = null;
  try {
    existing = window.localStorage.getItem(GUEST_TOKEN_STORAGE_KEY);
  } catch {
    existing = null;
  }

  if (!isValidTokenLength(existing)) {
    existing = readCookie(GUEST_TOKEN_COOKIE_NAME);
  }

  const token = isValidTokenLength(existing) ? existing : generateUuidV4();

  try {
    window.localStorage.setItem(GUEST_TOKEN_STORAGE_KEY, token);
  } catch {
    // Abaikan jika storage diblokir oleh mode privat ketat
  }
  writeGuestTokenCookie(token);

  return token;
}
