import { NextResponse } from "next/server";
import type {
  ApiError,
  ApiErrorCode,
  ApiErrorDetail,
  ApiSuccess,
} from "./types";

export function apiOk<T>(data: T, status = 200): NextResponse<ApiSuccess<T>> {
  return NextResponse.json<ApiSuccess<T>>(
    { ok: true, data },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export interface ApiErrorOptions {
  details?: ApiErrorDetail[];
  retryAfterSeconds?: number;
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  status: number,
  options?: ApiErrorOptions,
): NextResponse<ApiError> {
  const headers = new Headers({
    "Cache-Control": "no-store",
  });
  if (
    options?.retryAfterSeconds !== undefined &&
    Number.isFinite(options.retryAfterSeconds)
  ) {
    headers.set(
      "Retry-After",
      String(Math.max(1, Math.ceil(options.retryAfterSeconds))),
    );
  }

  const payload: ApiError = {
    ok: false,
    error: {
      code,
      message,
      ...(options?.details && options.details.length > 0
        ? { details: options.details }
        : {}),
    },
  };

  return NextResponse.json<ApiError>(payload, { status, headers });
}
