import { eq } from "drizzle-orm";
import { AccessToken } from "livekit-server-sdk";
import type { NextRequest } from "next/server";
import { getClientIp, parseJsonBody } from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import {
  getOptionalAuthUserId,
  isRoomExpired,
  resolveRoomRole,
} from "@/lib/api/rooms";
import type { LivekitTokenResponseData } from "@/lib/api/types";
import { db } from "@/lib/db";
import { rooms } from "@/lib/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { livekitTokenSchema } from "@/lib/validators/roomSchema";

const DEFAULT_SESSION_LIMIT_SEC = 300;
const MIN_TOKEN_TTL_SEC = 60;
const MAX_TOKEN_TTL_SEC = 600;

export async function POST(request: NextRequest) {
  try {
    const parsed = await parseJsonBody(
      request,
      livekitTokenSchema,
      "Data permintaan token LiveKit tidak valid.",
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const rateLimit = await checkRateLimit("livekit_token", getClientIp(request));
    if (!rateLimit.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Terlalu banyak permintaan token video. Coba lagi dalam beberapa menit.",
        429,
        { retryAfterSeconds: rateLimit.retryAfterSeconds },
      );
    }

    const apiKey = process.env.LIVEKIT_API_KEY?.trim();
    const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
    const livekitUrl =
      process.env.NEXT_PUBLIC_LIVEKIT_URL?.trim() ||
      process.env.LIVEKIT_URL?.trim();

    if (!apiKey || !apiSecret || !livekitUrl) {
      return apiError(
        "INTERNAL_ERROR",
        "Konfigurasi server LiveKit belum lengkap.",
        500,
      );
    }

    const roomRows = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, parsed.data.roomId))
      .limit(1);

    const room = roomRows[0];
    if (!room) {
      return apiError("NOT_FOUND", "Room tidak ditemukan.", 404);
    }

    if (
      isRoomExpired(room) ||
      room.status === "closed" ||
      room.status === "completed"
    ) {
      return apiError(
        "SESSION_EXPIRED",
        "Room ini sudah berakhir atau kedaluwarsa.",
        410,
      );
    }

    const authUserId = await getOptionalAuthUserId();
    const role = resolveRoomRole(room, {
      userId: authUserId,
      guestToken: parsed.data.guestToken,
    });

    if (!role) {
      return apiError(
        "FORBIDDEN",
        "Hanya peserta room yang dapat mengakses video stream.",
        403,
      );
    }

    const roomName = `room-${room.id}`;
    const identitySource = authUserId ?? parsed.data.guestToken;
    const identity = `${role}:${identitySource.slice(0, 8)}`;
    const rawLimit = room.config.sessionLimitSec ?? DEFAULT_SESSION_LIMIT_SEC;
    const ttlSeconds = Math.min(
      Math.max(rawLimit, MIN_TOKEN_TTL_SEC),
      MAX_TOKEN_TTL_SEC,
    );

    const accessToken = new AccessToken(apiKey, apiSecret, {
      identity,
      ttl: ttlSeconds,
    });

    accessToken.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });

    const token = await accessToken.toJwt();

    return apiOk<LivekitTokenResponseData>({
      token,
      livekitUrl,
      roomName,
      identity,
      role,
    });
  } catch (err) {
    console.error("[API] POST /api/livekit/token error:", err);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal menerbitkan token LiveKit.",
      500,
    );
  }
}
