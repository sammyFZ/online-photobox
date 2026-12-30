import type { NextResponse } from "next/server";
import type { z } from "zod";
import { guestTokenSchema } from "@/lib/validators/roomSchema";
import { apiError } from "./response";
import type { ApiError, ApiErrorDetail } from "./types";

export const GUEST_TOKEN_COOKIE = "duosnap_guest_token";
export const GUEST_TOKEN_HEADER = "x-guest-token";

export function getClientIp(request: Request): string {
  const vercelForwardedFor = request.headers.get("x-vercel-forwarded-for");
  if (vercelForwardedFor) {
    const firstIp = vercelForwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  return "unknown";
}

function readCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;

    const key = part.slice(0, eqIdx).trim();
    if (key !== name) continue;

    const rawValue = part.slice(eqIdx + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return null;
}

export function getGuestTokenFromRequest(request: Request): string | null {
  const headerToken = request.headers.get(GUEST_TOKEN_HEADER);
  if (headerToken !== null) {
    const parsedHeader = guestTokenSchema.safeParse(headerToken);
    if (parsedHeader.success) {
      return parsedHeader.data;
    }
  }

  const cookieToken = readCookieValue(request.headers.get("cookie"), GUEST_TOKEN_COOKIE);
  if (cookieToken !== null) {
    const parsedCookie = guestTokenSchema.safeParse(cookieToken);
    if (parsedCookie.success) {
      return parsedCookie.data;
    }
  }

  return null;
}

export function formatZodError(error: z.ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.filter(
      (segment): segment is string | number =>
        typeof segment === "string" || typeof segment === "number",
    ),
    message: issue.message,
  }));
}

export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>,
  invalidMessage = "Data permintaan tidak valid.",
): Promise<
  | { ok: true; data: T }
  | { ok: false; response: NextResponse<ApiError> }
> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return {
      ok: false,
      response: apiError("VALIDATION_ERROR", "Body JSON tidak valid.", 400),
    };
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      response: apiError("VALIDATION_ERROR", invalidMessage, 400, {
        details: formatZodError(parsed.error),
      }),
    };
  }

  return { ok: true, data: parsed.data };
}

const CONTROL_CHAR_REGEX = /[\x00-\x1f\x7f]/;
const DUMMY_ORIGIN = "https://duosnap.invalid";

/**
 * Mengizinkan redirect hanya ke path internal (mencegah open redirect termasuk bypass %09/tab).
 */
export function sanitizeRedirectPath(
  nextPath: string | null | undefined,
  fallback = "/",
): string {
  if (!nextPath) return fallback;
  if (CONTROL_CHAR_REGEX.test(nextPath)) return fallback;
  if (!nextPath.startsWith("/")) return fallback;
  if (nextPath.startsWith("//") || nextPath.startsWith("/\\")) return fallback;
  if (nextPath.includes("\\")) return fallback;

  try {
    const resolved = new URL(nextPath, DUMMY_ORIGIN);
    if (resolved.origin !== DUMMY_ORIGIN) {
      return fallback;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

export function getAppBaseUrl(request?: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Abaikan URL tidak valid dan lanjut ke fallback origin request.
    }
  }

  if (request) {
    try {
      return new URL(request.url).origin;
    } catch {
      // Abaikan dan gunakan localhost default.
    }
  }

  return "http://localhost:3000";
}
