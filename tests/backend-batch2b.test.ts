import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rateLimitMock = vi.hoisted(() => vi.fn());
const getUserMock = vi.hoisted(() => vi.fn());
const dbMocks = vi.hoisted(() => ({
  select: vi.fn(),
  from: vi.fn(),
  where: vi.fn(),
  limit: vi.fn(),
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
  },
}));

import { POST as livekitTokenHandler } from "@/app/api/livekit/token/route";
import { DEFAULT_ROOM_CONFIG } from "@/lib/db/schema";

const ROOM_ID = "7d9e1b4a-3c2d-4f1e-9a8b-1c2d3e4f5a6b";
const HOST_TOKEN = "9f8c2a1b-4c3d-4e5f-9a1b-2c3d4e5f6a7b";
const GUEST_TOKEN = "2a1b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OTHER_TOKEN = "deadbeef-1234-4a7b-8c9d-0e1f2a3b4c5d";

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
    config: { ...DEFAULT_ROOM_CONFIG, sessionLimitSec: 300 },
    createdAt: new Date("2026-12-23T09:00:00.000Z"),
    updatedAt: new Date("2026-12-23T09:00:00.000Z"),
    expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000),
    ...overrides,
  };
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const parts = jwt.split(".");
  expect(parts).toHaveLength(3);
  return JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as Record<
    string,
    unknown
  >;
}

describe("POST /api/livekit/token", () => {
  const originalApiKey = process.env.LIVEKIT_API_KEY;
  const originalApiSecret = process.env.LIVEKIT_API_SECRET;
  const originalUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.LIVEKIT_API_KEY = "APIkeyTest123";
    process.env.LIVEKIT_API_SECRET = "super-long-livekit-api-secret-for-hs256-signing";
    process.env.NEXT_PUBLIC_LIVEKIT_URL = "wss://duosnap-test.livekit.cloud";

    getUserMock.mockResolvedValue({ data: { user: null } });
    rateLimitMock.mockResolvedValue({ allowed: true, currentCount: 1, retryAfterSeconds: 0 });

    dbMocks.select.mockReturnValue({ from: dbMocks.from });
    dbMocks.from.mockReturnValue({ where: dbMocks.where });
    dbMocks.where.mockReturnValue({ limit: dbMocks.limit });
  });

  afterEach(() => {
    if (originalApiKey === undefined) delete process.env.LIVEKIT_API_KEY;
    else process.env.LIVEKIT_API_KEY = originalApiKey;

    if (originalApiSecret === undefined) delete process.env.LIVEKIT_API_SECRET;
    else process.env.LIVEKIT_API_SECRET = originalApiSecret;

    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_LIVEKIT_URL;
    else process.env.NEXT_PUBLIC_LIVEKIT_URL = originalUrl;
  });

  it("issues valid LiveKit JWT for host and guest with 300s TTL and no data publish", async () => {
    dbMocks.limit.mockResolvedValueOnce([makeRoomRow()]);
    const hostRes = await livekitTokenHandler(
      new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: ROOM_ID, guestToken: HOST_TOKEN }),
      }),
    );
    expect(hostRes.status).toBe(200);
    const hostJson = await hostRes.json();
    expect(hostJson).toMatchObject({
      ok: true,
      data: {
        livekitUrl: "wss://duosnap-test.livekit.cloud",
        roomName: `room-${ROOM_ID}`,
        identity: "host:9f8c2a1b",
        role: "host",
      },
    });

    const hostClaims = decodeJwtPayload(hostJson.data.token as string);
    expect(hostClaims.sub).toBe("host:9f8c2a1b");
    expect(hostClaims.video).toMatchObject({
      roomJoin: true,
      room: `room-${ROOM_ID}`,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });
    expect(Number(hostClaims.exp) - Number(hostClaims.nbf ?? hostClaims.iat)).toBe(300);

    dbMocks.limit.mockResolvedValueOnce([makeRoomRow()]);
    const guestRes = await livekitTokenHandler(
      new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: ROOM_ID, guestToken: GUEST_TOKEN }),
      }),
    );
    expect(guestRes.status).toBe(200);
    await expect(guestRes.json()).resolves.toMatchObject({
      ok: true,
      data: {
        identity: "guest:2a1b3c4d",
        role: "guest",
      },
    });
  });

  it("handles 400 validation error and 429 rate limiting", async () => {
    const badRes = await livekitTokenHandler(
      new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: "not-a-uuid", guestToken: "short" }),
      }),
    );
    expect(badRes.status).toBe(400);

    rateLimitMock.mockResolvedValueOnce({
      allowed: false,
      currentCount: 31,
      retryAfterSeconds: 600,
    });
    const rlRes = await livekitTokenHandler(
      new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: ROOM_ID, guestToken: HOST_TOKEN }),
      }),
    );
    expect(rlRes.status).toBe(429);
    expect(rlRes.headers.get("Retry-After")).toBe("600");
  });

  it("handles 404, 410 (expired/closed), 403 (non-participant), and 500 (missing env)", async () => {
    dbMocks.limit.mockResolvedValueOnce([]);
    const notFoundRes = await livekitTokenHandler(
      new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: ROOM_ID, guestToken: HOST_TOKEN }),
      }),
    );
    expect(notFoundRes.status).toBe(404);

    dbMocks.limit.mockResolvedValueOnce([
      makeRoomRow({ expiresAt: new Date(Date.now() - 1000) }),
    ]);
    const expiredRes = await livekitTokenHandler(
      new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: ROOM_ID, guestToken: HOST_TOKEN }),
      }),
    );
    expect(expiredRes.status).toBe(410);

    dbMocks.limit.mockResolvedValueOnce([makeRoomRow({ status: "closed" })]);
    const closedRes = await livekitTokenHandler(
      new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: ROOM_ID, guestToken: HOST_TOKEN }),
      }),
    );
    expect(closedRes.status).toBe(410);

    dbMocks.limit.mockResolvedValueOnce([makeRoomRow()]);
    const forbidRes = await livekitTokenHandler(
      new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: ROOM_ID, guestToken: OTHER_TOKEN }),
      }),
    );
    expect(forbidRes.status).toBe(403);

    delete process.env.LIVEKIT_API_SECRET;
    const envRes = await livekitTokenHandler(
      new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ roomId: ROOM_ID, guestToken: HOST_TOKEN }),
      }),
    );
    expect(envRes.status).toBe(500);
  });
});
