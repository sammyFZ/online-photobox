import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rateLimitMock = vi.hoisted(() => vi.fn());
const getUserMock = vi.hoisted(() => vi.fn());
const middlewareGetUserMock = vi.hoisted(() => vi.fn());

const storageListMock = vi.hoisted(() => vi.fn());
const createSessionUploadUrlsMock = vi.hoisted(() => vi.fn());
const verifySessionFilesExistMock = vi.hoisted(() => vi.fn());

const dbMocks = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  lastUpdateSet: vi.fn(),
  lastInsertValues: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: middlewareGetUserMock,
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdminClient: () => ({
    storage: {
      from: () => ({
        list: storageListMock,
      }),
    },
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: getUserMock,
    },
  }),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: rateLimitMock,
}));

vi.mock("@/lib/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/storage")>();
  return {
    ...actual,
    createSessionUploadUrls: createSessionUploadUrlsMock,
    verifySessionFilesExist: verifySessionFilesExistMock,
  };
});

vi.mock("@/lib/db", () => {
  const dbApi = {
    select: dbMocks.select,
    insert: dbMocks.insert,
    update: dbMocks.update,
    delete: dbMocks.delete,
  };
  return {
    db: {
      ...dbApi,
      transaction: async <T>(cb: (tx: typeof dbApi) => Promise<T>) => cb(dbApi),
    },
  };
});

import { PATCH as patchRoomHandler } from "@/app/api/rooms/[code]/route";
import { POST as claimSessionHandler } from "@/app/api/sessions/[id]/claim/route";
import { POST as completeSessionHandler } from "@/app/api/sessions/[id]/complete/route";
import { GET as getSessionHandler } from "@/app/api/sessions/[id]/route";
import { POST as initSessionHandler } from "@/app/api/sessions/init/route";
import { getClientIp } from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import { DEFAULT_ROOM_CONFIG } from "@/lib/db/schema";
import { verifySessionFilesExist } from "@/lib/storage";
import { middleware } from "@/middleware";

const HOST_TOKEN = "host-token-123456";
const GUEST_TOKEN = "guest-token-654321";
const HOST_USER_ID = "550e8400-e29b-41d4-a716-446655440001";
const ROOM_ID = "7d9e1b4a-3c2d-4f1e-9a8b-1c2d3e4f5a6b";
const SESSION_ID = "V1StGXR8_Z5jdH";

function makeQueryChain(result: unknown) {
  const promise = Promise.resolve(result);
  const chain: Record<string, unknown> = {
    from: () => chain,
    where: () => chain,
    leftJoin: () => chain,
    limit: () => chain,
    set: (values: unknown) => {
      dbMocks.lastUpdateSet(values);
      return chain;
    },
    values: (values: unknown) => {
      dbMocks.lastInsertValues(values);
      return chain;
    },
    returning: () => promise,
    then: promise.then.bind(promise),
    catch: promise.catch.bind(promise),
    finally: promise.finally.bind(promise),
  };
  return chain;
}

describe("Batch 3 Hardening", () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalSupabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://vqhnrwkjxeonbqyjljbg.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-test";

    getUserMock.mockResolvedValue({ data: { user: null } });
    middlewareGetUserMock.mockResolvedValue({ data: { user: null } });
    rateLimitMock.mockResolvedValue({ allowed: true, currentCount: 1, retryAfterSeconds: 0 });
    createSessionUploadUrlsMock.mockResolvedValue({
      bucket: "duosnap-media",
      uploads: {
        strip: { path: "s/strip.png", token: "t1", signedUrl: "https://u/1" },
        highlightGif: { path: "s/highlight.gif", token: "t2", signedUrl: "https://u/2" },
        liveStripGif: { path: "s/live-strip.gif", token: "t3", signedUrl: "https://u/3" },
      },
      uploadExpiresInSec: 120,
    });
    verifySessionFilesExistMock.mockResolvedValue({
      ok: true,
      missing: [],
      oversized: [],
      invalidType: [],
    });
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalSupabaseKey;
  });

  it("sets Cache-Control: no-store on apiOk and apiError and prioritizes trusted Vercel IP headers", () => {
    expect(apiOk({ hello: "world" }).headers.get("Cache-Control")).toBe("no-store");
    expect(apiError("NOT_FOUND", "Tidak ada.", 404).headers.get("Cache-Control")).toBe(
      "no-store",
    );

    const req = new Request("http://localhost:3000/api/rooms", {
      headers: {
        "x-forwarded-for": "1.1.1.1, 2.2.2.2",
        "x-real-ip": "9.9.9.9",
        "x-vercel-forwarded-for": "203.0.113.55, 10.0.0.1",
      },
    });
    expect(getClientIp(req)).toBe("203.0.113.55");
  });

  it("detects MIME type mismatch in verifySessionFilesExist", async () => {
    const actualStorage = await vi.importActual<typeof import("@/lib/storage")>(
      "@/lib/storage",
    );
    storageListMock.mockResolvedValueOnce({
      data: [
        { name: "strip.png", metadata: { size: 1024, mimetype: "image/gif" } },
        { name: "highlight.gif", metadata: { size: 1024, mimetype: "image/gif" } },
        { name: "live-strip.gif", metadata: { size: 1024, mimetype: "image/png" } },
      ],
      error: null,
    });

    const result = await actualStorage.verifySessionFilesExist("mime-check");
    expect(result).toEqual({
      ok: false,
      missing: [],
      oversized: [],
      invalidType: ["strip.png", "live-strip.gif"],
    });
    expect(verifySessionFilesExist).toBeDefined();
  });

  it("middleware protects /history for guests and allows authenticated users or public pages", async () => {
    const unauthHistory = await middleware(
      new NextRequest("http://localhost:3000/history?page=2"),
    );
    expect(unauthHistory.status).toBe(302);
    expect(unauthHistory.headers.get("location")).toBe(
      "http://localhost:3000/login?next=%2Fhistory%3Fpage%3D2",
    );

    middlewareGetUserMock.mockResolvedValueOnce({
      data: { user: { id: HOST_USER_ID } },
    });
    const authHistory = await middleware(
      new NextRequest("http://localhost:3000/history"),
    );
    expect(authHistory.status).toBe(200);

    const publicHome = await middleware(new NextRequest("http://localhost:3000/"));
    expect(publicHome.status).toBe(200);

    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const noEnvRes = await middleware(
      new NextRequest("http://localhost:3000/history"),
    );
    expect(noEnvRes.status).toBe(200);
  });

  it("POST /api/sessions/[id]/complete extends room expiresAt to 7 days and short-circuits when already ready", async () => {
    const sevenDaysLater = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const uploadingSession = {
      id: SESSION_ID,
      roomId: ROOM_ID,
      status: "uploading",
      expiresAt: sevenDaysLater,
    };
    const hostParticipant = {
      id: "p-1",
      sessionId: SESSION_ID,
      userId: null,
      guestToken: HOST_TOKEN,
      role: "host",
    };

    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([uploadingSession]))
      .mockReturnValueOnce(makeQueryChain([hostParticipant]));
    dbMocks.update
      .mockReturnValueOnce(makeQueryChain([]))
      .mockReturnValueOnce(makeQueryChain([{ code: "SNAP-7X9K" }]));

    const res1 = await completeSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}/complete`, {
        method: "POST",
        body: JSON.stringify({ guestToken: HOST_TOKEN }),
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(res1.status).toBe(200);
    expect(dbMocks.lastUpdateSet).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: "completed",
        expiresAt: sevenDaysLater,
      }),
    );

    // Idempotent fast-path ketika status sudah 'ready' (tidak memanggil storage.list ulang)
    verifySessionFilesExistMock.mockClear();
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([{ ...uploadingSession, status: "ready" }]))
      .mockReturnValueOnce(makeQueryChain([hostParticipant]))
      .mockReturnValueOnce(makeQueryChain([{ code: "SNAP-7X9K" }]));

    const res2 = await completeSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}/complete`, {
        method: "POST",
        body: JSON.stringify({ guestToken: HOST_TOKEN }),
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(res2.status).toBe(200);
    expect(verifySessionFilesExistMock).not.toHaveBeenCalled();
  });

  it("POST /api/sessions/init rejects closed room (409), deduplicates same host/guest identity, and cleans up on storage failure", async () => {
    const payload = {
      roomId: ROOM_ID,
      mode: "duo",
      gridCols: 2,
      gridRows: 2,
      frameStyle: "classic-pink",
      backgroundId: "sakura-dots",
      poseCount: 4,
      highlightGifDurationMs: 4800,
      liveStripGifDurationMs: 2200,
      guestToken: HOST_TOKEN,
    };

    // Room closed -> 409 ROOM_CLOSED
    dbMocks.select.mockReturnValueOnce(
      makeQueryChain([
        {
          id: ROOM_ID,
          status: "closed",
          hostUserId: null,
          hostGuestToken: HOST_TOKEN,
          guestUserId: null,
          guestGuestToken: GUEST_TOKEN,
          expiresAt: new Date(Date.now() + 60_000),
        },
      ]),
    );
    const closedRes = await initSessionHandler(
      new NextRequest("http://localhost:3000/api/sessions/init", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    );
    expect(closedRes.status).toBe(409);

    // Same userId on host & guest -> only 1 participant inserted
    getUserMock.mockResolvedValueOnce({ data: { user: { id: HOST_USER_ID } } });
    dbMocks.select.mockReturnValueOnce(
      makeQueryChain([
        {
          id: ROOM_ID,
          status: "active",
          hostUserId: HOST_USER_ID,
          hostGuestToken: HOST_TOKEN,
          guestUserId: HOST_USER_ID,
          guestGuestToken: GUEST_TOKEN,
          expiresAt: new Date(Date.now() + 60_000),
        },
      ]),
    );
    dbMocks.insert
      .mockReturnValueOnce(
        makeQueryChain([
          { id: SESSION_ID, expiresAt: new Date(Date.now() + 7 * 86400_000) },
        ]),
      )
      .mockReturnValueOnce(makeQueryChain([]));

    const dedupeRes = await initSessionHandler(
      new NextRequest("http://localhost:3000/api/sessions/init", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    );
    expect(dedupeRes.status).toBe(201);
    const insertedParticipants = dbMocks.lastInsertValues.mock.calls[1]?.[0] as unknown[];
    expect(insertedParticipants).toHaveLength(1);

    // Storage signed URL error -> best-effort delete orphan session row
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    dbMocks.select.mockReturnValueOnce(
      makeQueryChain([
        {
          id: ROOM_ID,
          status: "active",
          hostUserId: null,
          hostGuestToken: HOST_TOKEN,
          guestUserId: null,
          guestGuestToken: null,
          expiresAt: new Date(Date.now() + 60_000),
        },
      ]),
    );
    dbMocks.insert
      .mockReturnValueOnce(
        makeQueryChain([
          { id: SESSION_ID, expiresAt: new Date(Date.now() + 7 * 86400_000) },
        ]),
      )
      .mockReturnValueOnce(makeQueryChain([]));
    createSessionUploadUrlsMock.mockRejectedValueOnce(new Error("Storage down"));
    dbMocks.delete.mockReturnValueOnce(makeQueryChain([]));

    const failedStorageRes = await initSessionHandler(
      new NextRequest("http://localhost:3000/api/sessions/init", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    );
    expect(failedStorageRes.status).toBe(500);
    expect(dbMocks.delete).toHaveBeenCalledTimes(1);
    consoleSpy.mockRestore();
  });

  it("handles claim race (403), claim unique conflict (200), canClaim=false when already owned, and PATCH closed room (409)", async () => {
    const validSession = {
      id: SESSION_ID,
      roomId: ROOM_ID,
      mode: "duo",
      gridCols: 2,
      gridRows: 2,
      poseCount: 4,
      frameStyle: "classic-pink",
      backgroundId: "sakura-dots",
      photoStripKey: `sessions/${SESSION_ID}/strip.png`,
      highlightGifKey: `sessions/${SESSION_ID}/highlight.gif`,
      liveStripGifKey: `sessions/${SESSION_ID}/live-strip.gif`,
      highlightGifDurationMs: 4800,
      liveStripGifDurationMs: 2200,
      status: "ready",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 7 * 86400_000),
    };

    // Concurrent claim lost race (returning: []) -> 403
    getUserMock.mockResolvedValueOnce({ data: { user: { id: HOST_USER_ID } } });
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([validSession]))
      .mockReturnValueOnce(
        makeQueryChain([
          { id: "p-1", sessionId: SESSION_ID, userId: null, guestToken: HOST_TOKEN, role: "host" },
        ]),
      );
    dbMocks.update.mockReturnValueOnce(makeQueryChain([]));

    const raceRes = await claimSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}/claim`, {
        method: "POST",
        body: JSON.stringify({ guestToken: HOST_TOKEN }),
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(raceRes.status).toBe(403);

    // Unique 23505 (user sudah tercatat di sesi yang sama) -> 200 idempoten
    getUserMock.mockResolvedValueOnce({ data: { user: { id: HOST_USER_ID } } });
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([validSession]))
      .mockReturnValueOnce(
        makeQueryChain([
          { id: "p-2", sessionId: SESSION_ID, userId: null, guestToken: GUEST_TOKEN, role: "guest" },
        ]),
      );
    dbMocks.update.mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: () => Promise.reject({ code: "23505" }),
        }),
      }),
    });

    const dupClaimRes = await claimSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}/claim`, {
        method: "POST",
        body: JSON.stringify({ guestToken: GUEST_TOKEN }),
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(dupClaimRes.status).toBe(200);

    // GET /api/sessions/[id]: canClaim harus false jika user sudah memiliki baris participant sendiri
    getUserMock.mockResolvedValueOnce({ data: { user: { id: HOST_USER_ID } } });
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([{ session: validSession, roomCode: "SNAP-7X9K" }]))
      .mockReturnValueOnce(
        makeQueryChain([
          { id: "p-1", sessionId: SESSION_ID, userId: HOST_USER_ID, guestToken: HOST_TOKEN, role: "host" },
          { id: "p-2", sessionId: SESSION_ID, userId: null, guestToken: GUEST_TOKEN, role: "guest" },
        ]),
      );

    const detailRes = await getSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}`, {
        headers: { "x-guest-token": GUEST_TOKEN },
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(detailRes.status).toBe(200);
    await expect(detailRes.json()).resolves.toMatchObject({
      ok: true,
      data: { isOwner: true, canClaim: false },
    });

    // PATCH /api/rooms/[code] pada room completed -> 409 ROOM_CLOSED
    dbMocks.select.mockReturnValueOnce(
      makeQueryChain([
        {
          id: ROOM_ID,
          code: "SNAP-7X9K",
          mode: "duo",
          hostUserId: null,
          hostGuestToken: HOST_TOKEN,
          guestUserId: null,
          guestGuestToken: GUEST_TOKEN,
          status: "completed",
          config: { ...DEFAULT_ROOM_CONFIG },
          expiresAt: new Date(Date.now() + 60_000),
        },
      ]),
    );

    const patchClosedRes = await patchRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K", {
        method: "PATCH",
        body: JSON.stringify({
          guestToken: HOST_TOKEN,
          config: { swapPositions: true },
        }),
      }),
      { params: Promise.resolve({ code: "SNAP-7X9K" }) },
    );
    expect(patchClosedRes.status).toBe(409);
    await expect(patchClosedRes.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "ROOM_CLOSED" },
    });
  });
});
