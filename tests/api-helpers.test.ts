import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { apiError, apiOk } from "@/lib/api/response";

describe("api/response", () => {
  it("builds standard success envelope with custom status", async () => {
    const res = apiOk({ code: "SNAP-7X9K" }, 201);
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      data: { code: "SNAP-7X9K" },
    });
  });

  it("builds standard error envelope with details and Retry-After header", async () => {
    const res = apiError("RATE_LIMITED", "Terlalu banyak request.", 429, {
      details: [{ path: ["guestToken"], message: "Terlalu pendek" }],
      retryAfterSeconds: 120.2,
    });

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("121");
    await expect(res.json()).resolves.toEqual({
      ok: false,
      error: {
        code: "RATE_LIMITED",
        message: "Terlalu banyak request.",
        details: [{ path: ["guestToken"], message: "Terlalu pendek" }],
      },
    });
  });
});

describe("api/client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns parsed data when ok is true and auto-sets Content-Type for string body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { roomId: "r-1" } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const data = await apiFetch<{ roomId: string }>("/api/rooms", {
      method: "POST",
      body: JSON.stringify({ guestToken: "guest-token-1234" }),
    });

    expect(data).toEqual({ roomId: "r-1" });
    const [, calledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(calledInit.headers);
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("throws ApiClientError with status, code, and retryAfterSeconds on error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          error: {
            code: "RATE_LIMITED",
            message: "Terlalu banyak room dibuat.",
            details: [{ path: ["ip"], message: "Exceeded" }],
          },
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "45",
          },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/api/rooms")).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ApiClientError);
      const apiErr = err as ApiClientError;
      expect(apiErr.status).toBe(429);
      expect(apiErr.code).toBe("RATE_LIMITED");
      expect(apiErr.retryAfterSeconds).toBe(45);
      expect(apiErr.details).toEqual([{ path: ["ip"], message: "Exceeded" }]);
      return true;
    });
  });
});
