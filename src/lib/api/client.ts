import type { ApiErrorCode, ApiErrorDetail, ApiResponse } from "./types";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: ApiErrorDetail[];
  readonly retryAfterSeconds?: number;

  constructor(params: {
    message: string;
    status: number;
    code: ApiErrorCode;
    details?: ApiErrorDetail[];
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.retryAfterSeconds = params.retryAfterSeconds;
  }
}

function parseRetryAfterHeader(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * Wrapper native fetch untuk memanggil endpoint /api/** sesuai kontrak envelope DuoSnap.
 * Melempar ApiClientError saat response gagal atau ok === false.
 */
export async function apiFetch<T>(
  input: string,
  init?: RequestInit,
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (typeof init?.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(input, {
    ...init,
    headers,
  });

  const retryAfterSeconds = parseRetryAfterHeader(
    response.headers.get("Retry-After"),
  );

  let parsed: ApiResponse<T> | null = null;
  try {
    parsed = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiClientError({
      message: "Respons server tidak valid.",
      status: response.status,
      code: "INTERNAL_ERROR",
      retryAfterSeconds,
    });
  }

  if (!response.ok || !parsed.ok) {
    if (parsed && !parsed.ok) {
      throw new ApiClientError({
        message: parsed.error.message,
        status: response.status,
        code: parsed.error.code,
        details: parsed.error.details,
        retryAfterSeconds,
      });
    }

    throw new ApiClientError({
      message: `Permintaan gagal dengan status ${response.status}.`,
      status: response.status,
      code: "INTERNAL_ERROR",
      retryAfterSeconds,
    });
  }

  return parsed.data;
}
