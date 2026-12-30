import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const storageMocks = vi.hoisted(() => ({
  createSignedUploadUrl: vi.fn(),
  list: vi.fn(),
  remove: vi.fn(),
  from: vi.fn(),
}));

const supabaseServerMocks = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
  getUser: vi.fn(),
}));

const dbMocks = vi.hoisted(() => ({
  limit: vi.fn(),
  where: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdminClient: () => ({
    storage: {
      from: storageMocks.from,
    },
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      exchangeCodeForSession: supabaseServerMocks.exchangeCodeForSession,
      getUser: supabaseServerMocks.getUser,
    },
  }),
}));

vi.mock("@/lib/db", () => ({
  db: {
    select: dbMocks.select,
  },
}));

import { GET as meHandler } from "@/app/api/me/route";
import { GET as authCallbackHandler } from "@/app/auth/callback/route";
import {
  getAppBaseUrl,
  getClientIp,
  getGuestTokenFromRequest,
  parseJsonBody,
  sanitizeRedirectPath,
} from "@/lib/api/request";
import {
  MAX_GIF_BYTES,
  MAX_STRIP_BYTES,
  buildSessionMediaKeys,
  createSessionUploadUrls,
  deleteStorageObjects,
  getPublicMediaUrl,
  getSessionPublicUrls,
  verifySessionFilesExist,
} from "@/lib/storage";

describe("lib/storage", () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalBucket = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://vqhnrwkjxeonbqyjljbg.supabase.co/";
    delete process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET;

    storageMocks.from.mockReturnValue({
      createSignedUploadUrl: storageMocks.createSignedUploadUrl,
      list: storageMocks.list,
      remove: storageMocks.remove,
    });
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    if (originalBucket === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET = originalBucket;
    }
  });

  it("builds session media keys and public URLs cleanly", () => {
    expect(buildSessionMediaKeys("V1StGXR8_Z5jdH")).toEqual({
      strip: "sessions/V1StGXR8_Z5jdH/strip.png",
      highlightGif: "sessions/V1StGXR8_Z5jdH/highlight.gif",
      liveStripGif: "sessions/V1StGXR8_Z5jdH/live-strip.gif",
    });

    expect(getPublicMediaUrl("/sessions/abc/strip.png")).toBe(
      "https://vqhnrwkjxeonbqyjljbg.supabase.co/storage/v1/object/public/duosnap-media/sessions/abc/strip.png",
    );

    expect(
      getSessionPublicUrls("abc", {
        supabaseUrl: "https://example.supabase.co/",
        bucket: "custom-bucket",
      }),
    ).toEqual({
      strip: "https://example.supabase.co/storage/v1/object/public/custom-bucket/sessions/abc/strip.png",
      highlightGif:
        "https://example.supabase.co/storage/v1/object/public/custom-bucket/sessions/abc/highlight.gif",
      liveStripGif:
        "https://example.supabase.co/storage/v1/object/public/custom-bucket/sessions/abc/live-strip.gif",
    });
  });

  it("creates 3 signed upload URLs in parallel", async () => {
    storageMocks.createSignedUploadUrl.mockImplementation(async (key: string) => ({
      data: {
        path: key,
        token: `tok-${key}`,
        signedUrl: `https://signed.example/${key}`,
      },
      error: null,
    }));

    const result = await createSessionUploadUrls("sess1234567890");
    expect(storageMocks.from).toHaveBeenCalledWith("duosnap-media");
    expect(storageMocks.createSignedUploadUrl).toHaveBeenCalledTimes(3);
    expect(result.bucket).toBe("duosnap-media");
    expect(result.uploadExpiresInSec).toBe(120);
    expect(result.uploads.strip.path).toBe("sessions/sess1234567890/strip.png");
    expect(result.uploads.highlightGif.path).toBe("sessions/sess1234567890/highlight.gif");
    expect(result.uploads.liveStripGif.path).toBe("sessions/sess1234567890/live-strip.gif");
  });

  it("verifies uploaded session files and detects missing or oversized files", async () => {
    storageMocks.list.mockResolvedValueOnce({
      data: [
        {
          name: "strip.png",
          metadata: { size: MAX_STRIP_BYTES, mimetype: "image/png" },
        },
        {
          name: "highlight.gif",
          metadata: { size: MAX_GIF_BYTES, mimetype: "image/gif" },
        },
        {
          name: "live-strip.gif",
          metadata: { size: 1024, mimetype: "image/gif" },
        },
      ],
      error: null,
    });

    await expect(verifySessionFilesExist("ok-session")).resolves.toEqual({
      ok: true,
      missing: [],
      oversized: [],
      invalidType: [],
    });

    storageMocks.list.mockResolvedValueOnce({
      data: [
        {
          name: "strip.png",
          metadata: { size: MAX_STRIP_BYTES + 1, mimetype: "image/png" },
        },
        {
          name: "highlight.gif",
          metadata: { size: MAX_GIF_BYTES + 10, mimetype: "image/gif" },
        },
      ],
      error: null,
    });

    await expect(verifySessionFilesExist("bad-session")).resolves.toEqual({
      ok: false,
      missing: ["live-strip.gif"],
      oversized: ["strip.png", "highlight.gif"],
      invalidType: [],
    });
  });

  it("deduplicates and skips empty storage object deletions", async () => {
    expect(await deleteStorageObjects(["", "   "])).toBe(0);
    expect(storageMocks.remove).not.toHaveBeenCalled();

    storageMocks.remove.mockResolvedValueOnce({
      data: [{ name: "a" }, { name: "b" }],
      error: null,
    });

    const removed = await deleteStorageObjects([
      "sessions/1/strip.png",
      "/sessions/1/strip.png",
      "sessions/1/highlight.gif",
    ]);

    expect(removed).toBe(2);
    expect(storageMocks.remove).toHaveBeenCalledWith([
      "sessions/1/strip.png",
      "sessions/1/highlight.gif",
    ]);
  });
});

describe("lib/api/request", () => {
  const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

  afterEach(() => {
    if (originalAppUrl === undefined) {
      delete process.env.NEXT_PUBLIC_APP_URL;
    } else {
      process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
    }
  });

  it("extracts client IP from x-forwarded-for then x-real-ip", () => {
    const req1 = new Request("http://localhost:3000/api/rooms", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIp(req1)).toBe("203.0.113.10");

    const req2 = new Request("http://localhost:3000/api/rooms", {
      headers: { "x-real-ip": "198.51.100.5" },
    });
    expect(getClientIp(req2)).toBe("198.51.100.5");

    expect(getClientIp(new Request("http://localhost:3000/api/rooms"))).toBe("unknown");
  });

  it("reads guestToken with header priority, cookie fallback, and rejects invalid tokens", () => {
    const reqHeader = new Request("http://localhost:3000/api/me", {
      headers: {
        "x-guest-token": "header-token-1234",
        cookie: "duosnap_guest_token=cookie-token-5678",
      },
    });
    expect(getGuestTokenFromRequest(reqHeader)).toBe("header-token-1234");

    const reqCookie = new Request("http://localhost:3000/api/me", {
      headers: {
        "x-guest-token": "short",
        cookie: "other=1; duosnap_guest_token=cookie-token-5678",
      },
    });
    expect(getGuestTokenFromRequest(reqCookie)).toBe("cookie-token-5678");

    const reqInvalid = new Request("http://localhost:3000/api/me", {
      headers: { cookie: "duosnap_guest_token=bad" },
    });
    expect(getGuestTokenFromRequest(reqInvalid)).toBeNull();
  });

  it("sanitizes redirect paths to prevent open redirects", () => {
    expect(sanitizeRedirectPath("/history?page=2")).toBe("/history?page=2");
    expect(sanitizeRedirectPath("//evil.example")).toBe("/");
    expect(sanitizeRedirectPath("https://evil.example")).toBe("/");
    expect(sanitizeRedirectPath("/\\evil.example")).toBe("/");
    expect(sanitizeRedirectPath("/ok\r\nSet-Cookie: bad")).toBe("/");
    expect(sanitizeRedirectPath(null, "/login")).toBe("/login");
  });

  it("parses JSON body and returns standard Zod validation details", async () => {
    const schema = z.object({ count: z.number().int().min(1) });

    const okReq = new Request("http://localhost:3000/api/test", {
      method: "POST",
      body: JSON.stringify({ count: 3 }),
    });
    await expect(parseJsonBody(okReq, schema)).resolves.toEqual({
      ok: true,
      data: { count: 3 },
    });

    const badJsonReq = new Request("http://localhost:3000/api/test", {
      method: "POST",
      body: "{not-json",
    });
    const badJsonRes = await parseJsonBody(badJsonReq, schema);
    expect(badJsonRes.ok).toBe(false);
    if (!badJsonRes.ok) {
      expect(badJsonRes.response.status).toBe(400);
      await expect(badJsonRes.response.json()).resolves.toMatchObject({
        ok: false,
        error: { code: "VALIDATION_ERROR" },
      });
    }

    const badSchemaReq = new Request("http://localhost:3000/api/test", {
      method: "POST",
      body: JSON.stringify({ count: 0 }),
    });
    const badSchemaRes = await parseJsonBody(badSchemaReq, schema, "Payload salah.");
    expect(badSchemaRes.ok).toBe(false);
    if (!badSchemaRes.ok) {
      expect(badSchemaRes.response.status).toBe(400);
      const body = await badSchemaRes.response.json();
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(body.error.message).toBe("Payload salah.");
      expect(body.error.details[0].path).toEqual(["count"]);
    }
  });

  it("resolves app base URL safely", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://duosnap.app/";
    expect(getAppBaseUrl()).toBe("https://duosnap.app");

    delete process.env.NEXT_PUBLIC_APP_URL;
    expect(getAppBaseUrl(new Request("http://localhost:3001/auth/callback"))).toBe(
      "http://localhost:3001",
    );
  });
});

describe("GET /auth/callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
  });

  it("redirects to /login?error=oauth_callback_failed when code is missing", async () => {
    const req = new NextRequest("http://localhost:3000/auth/callback");
    const res = await authCallbackHandler(req);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?error=oauth_callback_failed",
    );
  });

  it("redirects to /login?error=oauth_callback_failed when exchange fails", async () => {
    supabaseServerMocks.exchangeCodeForSession.mockResolvedValueOnce({
      error: { message: "invalid code" },
    });

    const req = new NextRequest("http://localhost:3000/auth/callback?code=bad-code");
    const res = await authCallbackHandler(req);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?error=oauth_callback_failed",
    );
  });

  it("redirects to safe next path on success and neutralizes open redirect", async () => {
    supabaseServerMocks.exchangeCodeForSession.mockResolvedValue({ error: null });

    const safeReq = new NextRequest(
      "http://localhost:3000/auth/callback?code=good&next=%2Fhistory",
    );
    const safeRes = await authCallbackHandler(safeReq);
    expect(safeRes.status).toBe(302);
    expect(safeRes.headers.get("location")).toBe("http://localhost:3000/history");

    const evilReq = new NextRequest(
      "http://localhost:3000/auth/callback?code=good&next=//evil.example",
    );
    const evilRes = await authCallbackHandler(evilReq);
    expect(evilRes.status).toBe(302);
    expect(evilRes.headers.get("location")).toBe("http://localhost:3000/");
  });
});

describe("GET /api/me", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dbMocks.select.mockReturnValue({ from: dbMocks.from });
    dbMocks.from.mockReturnValue({ where: dbMocks.where });
    dbMocks.where.mockReturnValue({ limit: dbMocks.limit });
  });

  it("returns unauthenticated payload with guestToken", async () => {
    supabaseServerMocks.getUser.mockResolvedValueOnce({ data: { user: null } });

    const req = new NextRequest("http://localhost:3000/api/me", {
      headers: { "x-guest-token": "9f8c2a1b-4c3d-4e5f-9a1b-2c3d4e5f6a7b" },
    });
    const res = await meHandler(req);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      data: {
        authenticated: false,
        user: null,
        guestToken: "9f8c2a1b-4c3d-4e5f-9a1b-2c3d4e5f6a7b",
      },
    });
  });

  it("returns authenticated user profile from public.users", async () => {
    supabaseServerMocks.getUser.mockResolvedValueOnce({
      data: {
        user: {
          id: "550e8400-e29b-41d4-a716-446655440000",
          email: "sammy@example.com",
          user_metadata: {},
        },
      },
    });
    dbMocks.limit.mockResolvedValueOnce([
      {
        id: "550e8400-e29b-41d4-a716-446655440000",
        email: "sammy@example.com",
        displayName: "Sammy",
        avatarUrl: "https://lh3.googleusercontent.com/avatar",
      },
    ]);

    const req = new NextRequest("http://localhost:3000/api/me");
    const res = await meHandler(req);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      data: {
        authenticated: true,
        user: {
          id: "550e8400-e29b-41d4-a716-446655440000",
          email: "sammy@example.com",
          displayName: "Sammy",
          avatarUrl: "https://lh3.googleusercontent.com/avatar",
        },
        guestToken: null,
      },
    });
  });

  it("falls back to Supabase auth metadata when public.users row is missing", async () => {
    supabaseServerMocks.getUser.mockResolvedValueOnce({
      data: {
        user: {
          id: "550e8400-e29b-41d4-a716-446655440000",
          email: "baru@example.com",
          user_metadata: {
            full_name: "Pengguna Baru",
            avatar_url: "https://example.com/pic.png",
          },
        },
      },
    });
    dbMocks.limit.mockResolvedValueOnce([]);

    const req = new NextRequest("http://localhost:3000/api/me");
    const res = await meHandler(req);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      data: {
        authenticated: true,
        user: {
          id: "550e8400-e29b-41d4-a716-446655440000",
          email: "baru@example.com",
          displayName: "Pengguna Baru",
          avatarUrl: "https://example.com/pic.png",
        },
        guestToken: null,
      },
    });
  });
});
