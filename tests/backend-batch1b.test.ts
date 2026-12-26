import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimitMock = vi.hoisted(() => vi.fn());
const getUserMock = vi.hoisted(() => vi.fn());

const dbMocks = vi.hoisted(() => ({
  select: vi.fn(),
  from: vi.fn(),
  where: vi.fn(),
  limit: vi.fn(),
  insert: vi.fn(),
  values: vi.fn(),
  insertReturning: vi.fn(),
  update: vi.fn(),
  set: vi.fn(),
  updateWhere: vi.fn(),
  updateReturning: vi.fn(),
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

vi.mock("@/lib/db", () => ({
  db: {
    select: dbMocks.select,
    insert: dbMocks.insert,
    update: dbMocks.update,
  },
}));

import { POST as createRoomHandler } from "@/app/api/rooms/route";
import {
  GET as getRoomHandler,
  PATCH as patchRoomHandler,
} from "@/app/api/rooms/[code]/route";
import { POST as joinRoomHandler } from "@/app/api/rooms/[code]/join/route";
import {
  generateRoomCode,
  isRoomExpired,
  resolveRoomRole,
} from "@/lib/api/rooms";
import { DEFAULT_ROOM_CONFIG } from "@/lib/db/schema";
import { ROOM_CODE_REGEX, updateRoomSchema } from "@/lib/validators/roomSchema";

const HOST_TOKEN = "host-token-123456";
const GUEST_TOKEN = "guest-token-654321";
const OTHER_TOKEN = "other-token-999999";
const HOST_USER_ID = "550e8400-e29b-41d4-a716-446655440001";
const GUEST_USER_ID = "550e8400-e29b-41d4-a716-446655440002";

function makeRoomRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "7d9e1b4a-3c2d-4f1e-9a8b-1c2d3e4f5a6b",
    code: "SNAP-7X9K",
    mode: "duo",
    hostUserId: null,
    hostGuestToken: HOST_TOKEN,
    guestUserId: null,
    guestGuestToken: null,
    status: "waiting",
    config: { ...DEFAULT_ROOM_CONFIG },
    createdAt: new Date("2026-12-23T09:00:00.000Z"),
    updatedAt: new Date("2026-12-23T09:00:00.000Z"),
    expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000),
    ...overrides,
  };
}

function makeCodeContext(code: string) {
  return { params: Promise.resolve({ code }) };
}

describe("lib/api/rooms helpers", () => {
  it("generates room codes matching SNAP-XXXX without ambiguous chars", () => {
    for (let i = 0; i < 40; i += 1) {
      const code = generateRoomCode();
      expect(code).toMatch(ROOM_CODE_REGEX);
      expect(code.slice(5)).not.toMatch(/[0O1I]/);
    }
  });

  it("checks room expiration by status and expiresAt", () => {
    const now = new Date("2026-12-23T12:00:00.000Z");
    expect(
      isRoomExpired({ status: "active", expiresAt: new Date("2026-12-23T13:00:00.000Z") }, now),
    ).toBe(false);
    expect(
      isRoomExpired({ status: "active", expiresAt: new Date("2026-12-23T12:00:00.000Z") }, now),
    ).toBe(true);
    expect(
      isRoomExpired({ status: "expired", expiresAt: new Date("2026-12-23T15:00:00.000Z") }, now),
    ).toBe(true);
  });

  it("resolves host, guest, and unknown roles correctly", () => {
    const room = makeRoomRow({
      hostUserId: HOST_USER_ID,
      guestUserId: GUEST_USER_ID,
      guestGuestToken: GUEST_TOKEN,
    });

    expect(resolveRoomRole(room, { userId: HOST_USER_ID, guestToken: null })).toBe("host");
    expect(resolveRoomRole(room, { userId: null, guestToken: HOST_TOKEN })).toBe("host");
    expect(resolveRoomRole(room, { userId: GUEST_USER_ID, guestToken: null })).toBe("guest");
    expect(resolveRoomRole(room, { userId: null, guestToken: GUEST_TOKEN })).toBe("guest");
    expect(resolveRoomRole(room, { userId: null, guestToken: OTHER_TOKEN })).toBeNull();
  });
});

describe("updateRoomSchema", () => {
  it("accepts valid partial config or status updates", () => {
    expect(
      updateRoomSchema.safeParse({
        guestToken: HOST_TOKEN,
        status: "selecting_background",
        config: { bgType: "motif", bgValue: "starry-night", swapPositions: true },
      }).success,
    ).toBe(true);

    expect(
      updateRoomSchema.safeParse({
        guestToken: HOST_TOKEN,
        config: { bgValue: "#AABBCC" },
      }).success,
    ).toBe(true);
  });

  it("rejects empty update, invalid bgValue, and unknown config fields", () => {
    expect(updateRoomSchema.safeParse({ guestToken: HOST_TOKEN }).success).toBe(false);
    expect(updateRoomSchema.safeParse({ guestToken: HOST_TOKEN, config: {} }).success).toBe(false);
    expect(
      updateRoomSchema.safeParse({
        guestToken: HOST_TOKEN,
        config: { bgValue: "invalid-bg" },
      }).success,
    ).toBe(false);
    expect(
      updateRoomSchema.safeParse({
        guestToken: HOST_TOKEN,
        config: { unknownKey: true },
      }).success,
    ).toBe(false);
  });
});

describe("Rooms API route handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

    getUserMock.mockResolvedValue({ data: { user: null } });
    rateLimitMock.mockResolvedValue({ allowed: true, currentCount: 1, retryAfterSeconds: 0 });

    dbMocks.select.mockReturnValue({ from: dbMocks.from });
    dbMocks.from.mockReturnValue({ where: dbMocks.where });
    dbMocks.where.mockReturnValue({ limit: dbMocks.limit });

    dbMocks.insert.mockReturnValue({ values: dbMocks.values });
    dbMocks.values.mockReturnValue({ returning: dbMocks.insertReturning });

    dbMocks.update.mockReturnValue({ set: dbMocks.set });
    dbMocks.set.mockReturnValue({ where: dbMocks.updateWhere });
    dbMocks.updateWhere.mockReturnValue({ returning: dbMocks.updateReturning });
  });

  it("POST /api/rooms creates a room (201) and retries on unique violation 23505", async () => {
    const createdRoom = makeRoomRow({ code: "SNAP-8Y4M" });
    dbMocks.insertReturning
      .mockRejectedValueOnce({ code: "23505" })
      .mockResolvedValueOnce([createdRoom]);

    const req = new NextRequest("http://localhost:3000/api/rooms", {
      method: "POST",
      body: JSON.stringify({
        guestToken: HOST_TOKEN,
        gridCols: 2,
        gridRows: 2,
        frameStyle: "classic-pink",
      }),
    });

    const res = await createRoomHandler(req);
    expect(res.status).toBe(201);
    expect(dbMocks.insertReturning).toHaveBeenCalledTimes(2);
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      data: {
        roomId: createdRoom.id,
        code: "SNAP-8Y4M",
        mode: "duo",
        status: "waiting",
        joinUrl: "http://localhost:3000/room/SNAP-8Y4M",
        shortUrl: "http://localhost:3000/r/SNAP-8Y4M",
      },
    });
  });

  it("POST /api/rooms returns 429 RATE_LIMITED with Retry-After header", async () => {
    rateLimitMock.mockResolvedValueOnce({
      allowed: false,
      currentCount: 16,
      retryAfterSeconds: 1840,
    });

    const req = new NextRequest("http://localhost:3000/api/rooms", {
      method: "POST",
      body: JSON.stringify({ guestToken: HOST_TOKEN }),
    });

    const res = await createRoomHandler(req);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("1840");
    await expect(res.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "RATE_LIMITED" },
    });
  });

  it("GET /api/rooms/[code] handles valid info, 400, 404, and 410", async () => {
    const badRes = await getRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/BAD-CODE"),
      makeCodeContext("BAD-CODE"),
    );
    expect(badRes.status).toBe(400);

    dbMocks.limit.mockResolvedValueOnce([]);
    const notFoundRes = await getRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K"),
      makeCodeContext("SNAP-7X9K"),
    );
    expect(notFoundRes.status).toBe(404);

    dbMocks.limit.mockResolvedValueOnce([
      makeRoomRow({ expiresAt: new Date(Date.now() - 1000) }),
    ]);
    const expiredRes = await getRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K"),
      makeCodeContext("SNAP-7X9K"),
    );
    expect(expiredRes.status).toBe(410);

    dbMocks.limit.mockResolvedValueOnce([
      makeRoomRow({ status: "active", guestGuestToken: GUEST_TOKEN }),
    ]);
    const okRes = await getRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/snap-7x9k", {
        headers: { "x-guest-token": HOST_TOKEN },
      }),
      makeCodeContext("snap-7x9k"),
    );
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toMatchObject({
      ok: true,
      data: {
        code: "SNAP-7X9K",
        participantCount: 2,
        isFull: true,
        role: "host",
      },
    });
  });

  it("PATCH /api/rooms/[code] updates config for host and rejects guest with 403", async () => {
    const room = makeRoomRow({ status: "active", guestGuestToken: GUEST_TOKEN });
    dbMocks.limit.mockResolvedValueOnce([room]);

    const forbiddenRes = await patchRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K", {
        method: "PATCH",
        body: JSON.stringify({
          guestToken: GUEST_TOKEN,
          status: "selecting_background",
        }),
      }),
      makeCodeContext("SNAP-7X9K"),
    );
    expect(forbiddenRes.status).toBe(403);

    const updatedAt = new Date("2026-12-23T11:00:00.000Z");
    dbMocks.limit.mockResolvedValueOnce([room]);
    dbMocks.updateReturning.mockResolvedValueOnce([
      {
        ...room,
        status: "selecting_background",
        config: {
          ...room.config,
          bgType: "motif",
          bgValue: "starry-night",
          filter: "soft-pastel",
          swapPositions: true,
        },
        updatedAt,
      },
    ]);

    const okRes = await patchRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K", {
        method: "PATCH",
        body: JSON.stringify({
          guestToken: HOST_TOKEN,
          status: "selecting_background",
          config: {
            bgType: "motif",
            bgValue: "starry-night",
            filter: "soft-pastel",
            swapPositions: true,
          },
        }),
      }),
      makeCodeContext("SNAP-7X9K"),
    );
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toMatchObject({
      ok: true,
      data: {
        code: "SNAP-7X9K",
        status: "selecting_background",
        config: {
          frameStyle: "classic-pink",
          bgValue: "starry-night",
          filter: "soft-pastel",
          swapPositions: true,
        },
        updatedAt: updatedAt.toISOString(),
      },
    });
  });

  it("POST /api/rooms/[code]/join supports guest join, idempotent rejoin, 409 ROOM_CLOSED, and 409 ROOM_FULL", async () => {
    const waitingRoom = makeRoomRow();

    // Join sukses sebagai guest
    dbMocks.limit.mockResolvedValueOnce([waitingRoom]);
    dbMocks.updateReturning.mockResolvedValueOnce([
      { ...waitingRoom, guestGuestToken: GUEST_TOKEN, status: "active" },
    ]);
    const joinRes = await joinRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K/join", {
        method: "POST",
        body: JSON.stringify({ guestToken: GUEST_TOKEN }),
      }),
      makeCodeContext("SNAP-7X9K"),
    );
    expect(joinRes.status).toBe(200);
    await expect(joinRes.json()).resolves.toMatchObject({
      ok: true,
      data: { role: "guest", status: "active" },
    });

    // Idempotent rejoin oleh host
    dbMocks.limit.mockResolvedValueOnce([waitingRoom]);
    const hostRejoinRes = await joinRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K/join", {
        method: "POST",
        body: JSON.stringify({ guestToken: HOST_TOKEN }),
      }),
      makeCodeContext("SNAP-7X9K"),
    );
    expect(hostRejoinRes.status).toBe(200);
    await expect(hostRejoinRes.json()).resolves.toMatchObject({
      ok: true,
      data: { role: "host" },
    });

    // Room closed -> 409 ROOM_CLOSED
    dbMocks.limit.mockResolvedValueOnce([makeRoomRow({ status: "completed" })]);
    const closedRes = await joinRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K/join", {
        method: "POST",
        body: JSON.stringify({ guestToken: OTHER_TOKEN }),
      }),
      makeCodeContext("SNAP-7X9K"),
    );
    expect(closedRes.status).toBe(409);
    await expect(closedRes.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "ROOM_CLOSED" },
    });

    // Room full (atomic update returns 0 rows) -> 409 ROOM_FULL
    dbMocks.limit.mockResolvedValueOnce([
      makeRoomRow({ status: "active", guestGuestToken: GUEST_TOKEN }),
    ]);
    dbMocks.updateReturning.mockResolvedValueOnce([]);
    const fullRes = await joinRoomHandler(
      new NextRequest("http://localhost:3000/api/rooms/SNAP-7X9K/join", {
        method: "POST",
        body: JSON.stringify({ guestToken: OTHER_TOKEN }),
      }),
      makeCodeContext("SNAP-7X9K"),
    );
    expect(fullRes.status).toBe(409);
    await expect(fullRes.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "ROOM_FULL" },
    });
  });
});
