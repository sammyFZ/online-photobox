import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rateLimitMock = vi.hoisted(() => vi.fn());
const getUserMock = vi.hoisted(() => vi.fn());

const storageMocks = vi.hoisted(() => ({
  createSessionUploadUrls: vi.fn(),
  verifySessionFilesExist: vi.fn(),
  deleteStorageObjects: vi.fn(),
}));

const dbMocks = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  execute: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: rateLimitMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: getUserMock,
    },
  }),
}));

vi.mock("@/lib/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/storage")>();
  return {
    ...actual,
    createSessionUploadUrls: storageMocks.createSessionUploadUrls,
    verifySessionFilesExist: storageMocks.verifySessionFilesExist,
    deleteStorageObjects: storageMocks.deleteStorageObjects,
  };
});

vi.mock("@/lib/db", () => {
  const dbApi = {
    select: dbMocks.select,
    insert: dbMocks.insert,
    update: dbMocks.update,
    delete: dbMocks.delete,
    execute: dbMocks.execute,
  };
  return {
    db: {
      ...dbApi,
      transaction: async <T>(cb: (tx: typeof dbApi) => Promise<T>) => cb(dbApi),
    },
  };
});

import { GET as cronCleanupHandler } from "@/app/api/cron/cleanup/route";
import { GET as historyHandler } from "@/app/api/history/route";
import { POST as claimSessionHandler } from "@/app/api/sessions/[id]/claim/route";
import { POST as completeSessionHandler } from "@/app/api/sessions/[id]/complete/route";
import {
  DELETE as deleteSessionHandler,
  GET as getSessionHandler,
} from "@/app/api/sessions/[id]/route";
import { POST as initSessionHandler } from "@/app/api/sessions/init/route";
import { GET as shortLinkHandler } from "@/app/r/[code]/route";
import {
  computeRemainingDays,
  generateSessionId,
  isSessionExpired,
} from "@/lib/api/sessions";
import { DEFAULT_ROOM_CONFIG } from "@/lib/db/schema";
import {
  historyQuerySchema,
  initSessionSchema,
  sessionIdSchema,
} from "@/lib/validators/sessionSchema";

const HOST_TOKEN = "host-token-123456";
const GUEST_TOKEN = "guest-token-654321";
const OTHER_TOKEN = "other-token-999999";
const HOST_USER_ID = "550e8400-e29b-41d4-a716-446655440001";
const ROOM_ID = "7d9e1b4a-3c2d-4f1e-9a8b-1c2d3e4f5a6b";
const SESSION_ID = "V1StGXR8_Z5jdH";

function makeQueryChain(result: unknown) {
  const promise = Promise.resolve(result);
  const chain: Record<string, unknown> = {
    from: () => chain,
    where: () => chain,
    leftJoin: () => chain,
    innerJoin: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    offset: () => chain,
    set: () => chain,
    values: () => chain,
    returning: () => promise,
    then: promise.then.bind(promise),
    catch: promise.catch.bind(promise),
    finally: promise.finally.bind(promise),
  };
  return chain;
}

function makeRoomRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ROOM_ID,
    code: "SNAP-7X9K",
    mode: "duo",
    hostUserId: null,
    hostGuestToken: HOST_TOKEN,
    guestUserId: null,
    guestGuestToken: GUEST_TOKEN,
    status: "active",
    config: { ...DEFAULT_ROOM_CONFIG },
    createdAt: new Date("2026-12-23T09:00:00.000Z"),
    updatedAt: new Date("2026-12-23T09:00:00.000Z"),
    expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000),
    ...overrides,
  };
}

function makeSessionRow(overrides: Record<string, unknown> = {}) {
  return {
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
    createdAt: new Date("2026-12-23T09:00:00.000Z"),
    expiresAt: new Date(Date.now() + 6.2 * 24 * 60 * 60 * 1000),
    ...overrides,
  };
}

describe("session helpers & validators (Batch 2A)", () => {
  it("generates 14-char URL-safe session IDs and computes remaining days", () => {
    const id = generateSessionId();
    expect(id).toHaveLength(14);
    expect(sessionIdSchema.safeParse(id).success).toBe(true);
    expect(sessionIdSchema.safeParse("bad/id!").success).toBe(false);

    const now = new Date("2026-12-23T00:00:00.000Z");
    expect(isSessionExpired(new Date("2026-12-22T23:59:59.000Z"), now)).toBe(true);
    expect(computeRemainingDays(new Date("2026-12-29T12:00:00.000Z"), now)).toBe(7);
    expect(computeRemainingDays(new Date("2026-12-22T00:00:00.000Z"), now)).toBe(0);
  });

  it("enforces roomId rule for solo vs duo and validates history query", () => {
    const base = {
      gridCols: 2,
      gridRows: 2,
      frameStyle: "classic-pink",
      backgroundId: "sakura-dots",
      poseCount: 4,
      highlightGifDurationMs: 4800,
      liveStripGifDurationMs: 2200,
      guestToken: HOST_TOKEN,
    };

    expect(initSessionSchema.safeParse({ ...base, mode: "duo" }).success).toBe(false);
    expect(initSessionSchema.safeParse({ ...base, mode: "duo", roomId: ROOM_ID }).success).toBe(
      true,
    );
    expect(initSessionSchema.safeParse({ ...base, mode: "solo", roomId: ROOM_ID }).success).toBe(
      false,
    );
    expect(initSessionSchema.safeParse({ ...base, mode: "solo" }).success).toBe(true);

    expect(historyQuerySchema.parse({})).toEqual({ page: 1, limit: 12, mode: "all" });
    expect(historyQuerySchema.safeParse({ limit: 50 }).success).toBe(false);
  });
});

describe("Batch 2A API route handlers", () => {
  const originalCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://vqhnrwkjxeonbqyjljbg.supabase.co";
    process.env.CRON_SECRET = "super-secret-cron-token";

    getUserMock.mockResolvedValue({ data: { user: null } });
    rateLimitMock.mockResolvedValue({ allowed: true, currentCount: 1, retryAfterSeconds: 0 });
    storageMocks.createSessionUploadUrls.mockResolvedValue({
      bucket: "duosnap-media",
      uploads: {
        strip: { path: "s/strip.png", token: "t1", signedUrl: "https://u/1" },
        highlightGif: { path: "s/highlight.gif", token: "t2", signedUrl: "https://u/2" },
        liveStripGif: { path: "s/live-strip.gif", token: "t3", signedUrl: "https://u/3" },
      },
      uploadExpiresInSec: 120,
    });
    storageMocks.verifySessionFilesExist.mockResolvedValue({
      ok: true,
      missing: [],
      oversized: [],
      invalidType: [],
    });
    storageMocks.deleteStorageObjects.mockResolvedValue(3);
  });

  afterEach(() => {
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
  });

  it("POST /api/sessions/init creates duo session + 2 participants (201) and blocks guest (403)", async () => {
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

    // Guest mencoba init -> 403
    dbMocks.select.mockReturnValueOnce(makeQueryChain([makeRoomRow()]));
    const guestRes = await initSessionHandler(
      new NextRequest("http://localhost:3000/api/sessions/init", {
        method: "POST",
        body: JSON.stringify({ ...payload, guestToken: GUEST_TOKEN }),
      }),
    );
    expect(guestRes.status).toBe(403);

    // Host sukses init -> 201
    dbMocks.select.mockReturnValueOnce(makeQueryChain([makeRoomRow()]));
    dbMocks.insert
      .mockReturnValueOnce(makeQueryChain([makeSessionRow({ status: "uploading" })]))
      .mockReturnValueOnce(makeQueryChain([]));

    const okRes = await initSessionHandler(
      new NextRequest("http://localhost:3000/api/sessions/init", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    );
    expect(okRes.status).toBe(201);
    expect(dbMocks.insert).toHaveBeenCalledTimes(2);
    await expect(okRes.json()).resolves.toMatchObject({
      ok: true,
      data: {
        bucket: "duosnap-media",
        uploadExpiresInSec: 120,
      },
    });
  });

  it("POST /api/sessions/[id]/complete verifies storage (422) and finalizes session (200)", async () => {
    const hostParticipant = {
      id: "p-1",
      sessionId: SESSION_ID,
      userId: null,
      guestToken: HOST_TOKEN,
      role: "host",
    };

    // File belum lengkap -> 422
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([makeSessionRow({ status: "uploading" })]))
      .mockReturnValueOnce(makeQueryChain([hostParticipant]));
    storageMocks.verifySessionFilesExist.mockResolvedValueOnce({
      ok: false,
      missing: ["live-strip.gif"],
      oversized: [],
      invalidType: [],
    });

    const incompleteRes = await completeSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}/complete`, {
        method: "POST",
        body: JSON.stringify({ guestToken: HOST_TOKEN }),
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(incompleteRes.status).toBe(422);
    await expect(incompleteRes.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "MEDIA_UPLOAD_INCOMPLETE" },
    });

    // Sukses -> 200
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([makeSessionRow({ status: "uploading" })]))
      .mockReturnValueOnce(makeQueryChain([hostParticipant]));
    dbMocks.update
      .mockReturnValueOnce(makeQueryChain([]))
      .mockReturnValueOnce(makeQueryChain([{ code: "SNAP-7X9K" }]));

    const okRes = await completeSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}/complete`, {
        method: "POST",
        body: JSON.stringify({ guestToken: HOST_TOKEN }),
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toMatchObject({
      ok: true,
      data: {
        sessionId: SESSION_ID,
        shareUrl: `http://localhost:3000/s/${SESSION_ID}`,
        shortUrl: "http://localhost:3000/r/SNAP-7X9K",
      },
    });
  });

  it("GET and DELETE /api/sessions/[id] handle detail, 410, 401, 403, and delete", async () => {
    // Expired -> 410
    dbMocks.select.mockReturnValueOnce(
      makeQueryChain([
        {
          session: makeSessionRow({ expiresAt: new Date(Date.now() - 1000) }),
          roomCode: "SNAP-7X9K",
        },
      ]),
    );
    const expiredRes = await getSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}`),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(expiredRes.status).toBe(410);

    // Detail sukses dengan isOwner & canClaim
    dbMocks.select
      .mockReturnValueOnce(
        makeQueryChain([{ session: makeSessionRow(), roomCode: "SNAP-7X9K" }]),
      )
      .mockReturnValueOnce(
        makeQueryChain([
          { id: "p-1", sessionId: SESSION_ID, userId: null, guestToken: HOST_TOKEN, role: "host" },
        ]),
      );
    const okGetRes = await getSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}`, {
        headers: { "x-guest-token": HOST_TOKEN },
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(okGetRes.status).toBe(200);
    await expect(okGetRes.json()).resolves.toMatchObject({
      ok: true,
      data: {
        id: SESSION_ID,
        roomCode: "SNAP-7X9K",
        isOwner: true,
        canClaim: true,
      },
    });

    // DELETE tanpa identitas -> 401
    const unauthDel = await deleteSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(unauthDel.status).toBe(401);

    // DELETE bukan pemilik -> 403
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([makeSessionRow()]))
      .mockReturnValueOnce(
        makeQueryChain([
          { id: "p-1", sessionId: SESSION_ID, userId: null, guestToken: HOST_TOKEN, role: "host" },
        ]),
      );
    const forbidDel = await deleteSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}`, {
        method: "DELETE",
        headers: { "x-guest-token": OTHER_TOKEN },
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(forbidDel.status).toBe(403);

    // DELETE sukses -> hapus storage lalu DB
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([makeSessionRow()]))
      .mockReturnValueOnce(
        makeQueryChain([
          { id: "p-1", sessionId: SESSION_ID, userId: null, guestToken: HOST_TOKEN, role: "host" },
        ]),
      );
    dbMocks.delete.mockReturnValueOnce(makeQueryChain([]));
    const okDel = await deleteSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}`, {
        method: "DELETE",
        headers: { "x-guest-token": HOST_TOKEN },
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(okDel.status).toBe(200);
    expect(storageMocks.deleteStorageObjects).toHaveBeenCalledTimes(1);
    expect(dbMocks.delete).toHaveBeenCalledTimes(1);
  });

  it("POST /api/sessions/[id]/claim requires login (401) and claims guest row (200)", async () => {
    const unauthRes = await claimSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}/claim`, {
        method: "POST",
        body: JSON.stringify({ guestToken: HOST_TOKEN }),
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(unauthRes.status).toBe(401);

    getUserMock.mockResolvedValueOnce({ data: { user: { id: HOST_USER_ID } } });
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([makeSessionRow()]))
      .mockReturnValueOnce(
        makeQueryChain([
          { id: "p-1", sessionId: SESSION_ID, userId: null, guestToken: HOST_TOKEN, role: "host" },
        ]),
      );
    dbMocks.update.mockReturnValueOnce(makeQueryChain([{ id: "p-1" }]));

    const okRes = await claimSessionHandler(
      new NextRequest(`http://localhost:3000/api/sessions/${SESSION_ID}/claim`, {
        method: "POST",
        body: JSON.stringify({ guestToken: HOST_TOKEN }),
      }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toEqual({
      ok: true,
      data: { claimed: true, sessionId: SESSION_ID },
    });
  });

  it("GET /r/[code] redirects to latest ready session, active room, or returns 410", async () => {
    // Ada sesi ready -> /s/[id]
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([makeRoomRow()]))
      .mockReturnValueOnce(makeQueryChain([{ id: SESSION_ID }]));
    const toSession = await shortLinkHandler(
      new NextRequest("http://localhost:3000/r/SNAP-7X9K"),
      { params: Promise.resolve({ code: "SNAP-7X9K" }) },
    );
    expect(toSession.status).toBe(302);
    expect(toSession.headers.get("location")).toBe(
      `http://localhost:3000/s/${SESSION_ID}`,
    );

    // Belum ada sesi, room aktif -> /room/[code]
    dbMocks.select
      .mockReturnValueOnce(makeQueryChain([makeRoomRow()]))
      .mockReturnValueOnce(makeQueryChain([]));
    const toRoom = await shortLinkHandler(
      new NextRequest("http://localhost:3000/r/SNAP-7X9K"),
      { params: Promise.resolve({ code: "SNAP-7X9K" }) },
    );
    expect(toRoom.status).toBe(302);
    expect(toRoom.headers.get("location")).toBe(
      "http://localhost:3000/room/SNAP-7X9K",
    );

    // Tidak ada room -> 410
    dbMocks.select.mockReturnValueOnce(makeQueryChain([]));
    const goneRes = await shortLinkHandler(
      new NextRequest("http://localhost:3000/r/SNAP-7X9K"),
      { params: Promise.resolve({ code: "SNAP-7X9K" }) },
    );
    expect(goneRes.status).toBe(410);
  });

  it("GET /api/history enforces auth (401), validates query (400), and returns paginated sessions", async () => {
    const unauthRes = await historyHandler(
      new NextRequest("http://localhost:3000/api/history"),
    );
    expect(unauthRes.status).toBe(401);

    getUserMock.mockResolvedValueOnce({
      data: { user: { id: HOST_USER_ID, email: "sammy@example.com", user_metadata: {} } },
    });
    const badQueryRes = await historyHandler(
      new NextRequest("http://localhost:3000/api/history?limit=99"),
    );
    expect(badQueryRes.status).toBe(400);

    getUserMock.mockResolvedValueOnce({
      data: { user: { id: HOST_USER_ID, email: "sammy@example.com", user_metadata: {} } },
    });
    dbMocks.select
      .mockReturnValueOnce(
        makeQueryChain([
          {
            id: HOST_USER_ID,
            email: "sammy@example.com",
            displayName: "sammyzebua",
            avatarUrl: null,
          },
        ]),
      )
      .mockReturnValueOnce(makeQueryChain([{ total: 1 }]))
      .mockReturnValueOnce(
        makeQueryChain([
          {
            session: makeSessionRow(),
            role: "host",
            roomCode: "SNAP-7X9K",
          },
        ]),
      );

    const okRes = await historyHandler(
      new NextRequest("http://localhost:3000/api/history?page=1&limit=12&mode=duo"),
    );
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toMatchObject({
      ok: true,
      data: {
        user: { displayName: "sammyzebua" },
        sessions: [{ id: SESSION_ID, roomCode: "SNAP-7X9K", role: "host" }],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
      },
    });
  });

  it("GET /api/cron/cleanup enforces CRON_SECRET (401) and cleans storage before DB RPC (200)", async () => {
    const unauthRes = await cronCleanupHandler(
      new NextRequest("http://localhost:3000/api/cron/cleanup", {
        headers: { authorization: "Bearer wrong-secret" },
      }),
    );
    expect(unauthRes.status).toBe(401);

    dbMocks.select.mockReturnValueOnce(
      makeQueryChain([
        {
          photoStripKey: "sessions/old/strip.png",
          highlightGifKey: "sessions/old/highlight.gif",
          liveStripGifKey: "sessions/old/live-strip.gif",
        },
      ]),
    );
    dbMocks.execute.mockResolvedValueOnce([
      {
        result: {
          deleted_sessions: 1,
          deleted_stale_uploads: 2,
          deleted_rooms: 3,
          deleted_rate_limits: 4,
        },
      },
    ]);

    const okRes = await cronCleanupHandler(
      new NextRequest("http://localhost:3000/api/cron/cleanup", {
        headers: { authorization: "Bearer super-secret-cron-token" },
      }),
    );
    expect(okRes.status).toBe(200);
    expect(storageMocks.deleteStorageObjects).toHaveBeenCalledWith([
      "sessions/old/strip.png",
      "sessions/old/highlight.gif",
      "sessions/old/live-strip.gif",
    ]);
    const deleteOrder = storageMocks.deleteStorageObjects.mock.invocationCallOrder[0];
    const rpcOrder = dbMocks.execute.mock.invocationCallOrder[0];
    expect(deleteOrder).toBeDefined();
    expect(rpcOrder).toBeDefined();
    expect(deleteOrder!).toBeLessThan(rpcOrder!);
    await expect(okRes.json()).resolves.toMatchObject({
      ok: true,
      data: {
        deletedStorageFiles: 3,
        deletedSessions: 1,
        deletedStaleUploads: 2,
        deletedRooms: 3,
        deletedRateLimits: 4,
      },
    });
  });
});
