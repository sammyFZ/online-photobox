import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimitMock = vi.hoisted(() => vi.fn());
const exchangeCodeMock = vi.hoisted(() => vi.fn());
const getUserMock = vi.hoisted(() => vi.fn());
const storageMocks = vi.hoisted(() => ({
  list: vi.fn(),
  deleteStorageObjects: vi.fn(),
  verifySessionFilesExist: vi.fn(),
}));
const dbMocks = vi.hoisted(() => ({
  select: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: rateLimitMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      exchangeCodeForSession: exchangeCodeMock,
      getUser: getUserMock,
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdminClient: () => ({
    storage: {
      from: () => ({
        list: storageMocks.list,
      }),
    },
  }),
}));

vi.mock("@/lib/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/storage")>();
  return {
    ...actual,
    deleteStorageObjects: storageMocks.deleteStorageObjects,
    verifySessionFilesExist: storageMocks.verifySessionFilesExist,
  };
});

vi.mock("@/lib/db", () => ({
  db: {
    select: dbMocks.select,
  },
}));

import { POST as joinRoomHandler } from "@/app/api/rooms/[code]/join/route";
import { GET as getRoomHandler } from "@/app/api/rooms/[code]/route";
import { POST as completeSessionHandler } from "@/app/api/sessions/[id]/complete/route";
import { GET as authCallbackHandler } from "@/app/auth/callback/route";
import { sanitizeRedirectPath } from "@/lib/api/request";
import { sanitizeNextPath } from "@/lib/history/formatters";
import { buildRoomChannelName } from "@/lib/realtime/room-channel";

function makeQueryChain(result: unknown) {
  const promise = Promise.resolve(result);
  const chain: Record<string, unknown> = {
    from: () => chain,
    where: () => chain,
    limit: () => chain,
    then: promise.then.bind(promise),
    catch: promise.catch.bind(promise),
    finally: promise.finally.bind(promise),
  };
  return chain;
}

describe("Audit Batch Fix 1 — Security & API Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_APP_URL = "https://duosnap.prod.example";
    exchangeCodeMock.mockResolvedValue({ error: null });
    getUserMock.mockResolvedValue({ data: { user: null } });
    rateLimitMock.mockResolvedValue({ allowed: true, currentCount: 1, retryAfterSeconds: 0 });
    storageMocks.deleteStorageObjects.mockResolvedValue(1);
  });

  it("blocks %09 tab and control-char open redirects in both sanitizers", () => {
    expect(sanitizeRedirectPath("/\t/evil.com")).toBe("/");
    expect(sanitizeRedirectPath("/\u0000/evil.com")).toBe("/");
    expect(sanitizeRedirectPath("/history?page=2#top")).toBe("/history?page=2#top");

    expect(sanitizeNextPath("/\t/evil.com", "/")).toBe("/");
    expect(sanitizeNextPath("/\r\n/evil.com", "/history")).toBe("/history");
    expect(sanitizeNextPath("/s/V1StGXR8_Z5jdH?claim=1", "/")).toBe(
      "/s/V1StGXR8_Z5jdH?claim=1",
    );
  });

  it("preserves request origin in /auth/callback and neutralizes %09 open redirect", async () => {
    const previewReq = new NextRequest(
      "https://preview-123.vercel.app/auth/callback?code=abc&next=/history",
    );
    const previewRes = await authCallbackHandler(previewReq);
    expect(previewRes.status).toBe(302);
    expect(previewRes.headers.get("location")).toBe(
      "https://preview-123.vercel.app/history",
    );

    const evilReq = new NextRequest(
      "https://preview-123.vercel.app/auth/callback?code=abc&next=%2F%09%2Fevil.com",
    );
    const evilRes = await authCallbackHandler(evilReq);
    expect(evilRes.status).toBe(302);
    expect(evilRes.headers.get("location")).toBe(
      "https://preview-123.vercel.app/",
    );
  });

  it("uses UUID-based photobox:room:{roomId} channel naming", () => {
    expect(
      buildRoomChannelName("7d9e1b4a-3c2d-4f1e-9a8b-1c2d3e4f5a6b"),
    ).toBe("photobox:room:7d9e1b4a-3c2d-4f1e-9a8b-1c2d3e4f5a6b");
  });

  it("fails closed in verifySessionFilesExist when size or mimetype metadata is missing", async () => {
    const actualStorage = await vi.importActual<typeof import("@/lib/storage")>(
      "@/lib/storage",
    );
    storageMocks.list.mockResolvedValueOnce({
      data: [
        { name: "strip.png", metadata: {} },
        { name: "highlight.gif", metadata: { size: "1024", mimetype: "image/gif" } },
        { name: "live-strip.gif", metadata: { size: 2048 } },
      ],
      error: null,
    });

    const result = await actualStorage.verifySessionFilesExist("fail-closed-test");
    expect(result).toEqual({
      ok: false,
      missing: ["strip.png"],
      oversized: [],
      invalidType: ["strip.png", "live-strip.gif"],
    });
  });

  it("deletes rejected oversized/invalidType storage objects immediately on 422", async () => {
    const sessionId = "V1StGXR8_Z5jdH";
    dbMocks.select
      .mockReturnValueOnce(
        makeQueryChain([
          {
            id: sessionId,
            roomId: null,
            status: "uploading",
            expiresAt: new Date(Date.now() + 86400_000),
          },
        ]),
      )
      .mockReturnValueOnce(
        makeQueryChain([
          {
            id: "p-1",
            sessionId,
            userId: null,
            guestToken: "host-token-123456",
            role: "host",
          },
        ]),
      );

    storageMocks.verifySessionFilesExist.mockResolvedValueOnce({
      ok: false,
      missing: [],
      oversized: ["strip.png"],
      invalidType: ["highlight.gif"],
    });

    const res = await completeSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${sessionId}/complete`, {
        method: "POST",
        body: JSON.stringify({ guestToken: "host-token-123456" }),
      }),
      { params: Promise.resolve({ id: sessionId }) },
    );
    expect(res.status).toBe(422);
    expect(storageMocks.deleteStorageObjects).toHaveBeenCalledWith([
      `sessions/${sessionId}/strip.png`,
      `sessions/${sessionId}/highlight.gif`,
    ]);
  });

  it("enforces rate limiting on GET /api/rooms/[code] and POST /api/rooms/[code]/join", async () => {
    rateLimitMock.mockResolvedValueOnce({
      allowed: false,
      currentCount: 61,
      retryAfterSeconds: 120,
    });
    const lookupRes = await getRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K"),
      { params: Promise.resolve({ code: "SNAP-7X9K" }) },
    );
    expect(lookupRes.status).toBe(429);
    expect(lookupRes.headers.get("Retry-After")).toBe("120");

    rateLimitMock.mockResolvedValueOnce({
      allowed: false,
      currentCount: 61,
      retryAfterSeconds: 240,
    });
    const joinRes = await joinRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K/join", {
        method: "POST",
        body: JSON.stringify({ guestToken: "guest-token-123456" }),
      }),
      { params: Promise.resolve({ code: "SNAP-7X9K" }) },
    );
    expect(joinRes.status).toBe(429);
    expect(joinRes.headers.get("Retry-After")).toBe("240");
  });
});
