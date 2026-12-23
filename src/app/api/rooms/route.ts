import type { NextRequest } from "next/server";
import { getAppBaseUrl, getClientIp, parseJsonBody } from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import {
  generateRoomCode,
  getOptionalAuthUserId,
  isUniqueConstraintError,
} from "@/lib/api/rooms";
import type { CreateRoomResponseData, RoomStatus } from "@/lib/api/types";
import { db } from "@/lib/db";
import { DEFAULT_ROOM_CONFIG, rooms, type RoomConfig } from "@/lib/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { createRoomSchema } from "@/lib/validators/roomSchema";
import type { BoothMode } from "@/stores/useBoothStore";

const MAX_CODE_RETRIES = 5;

export async function POST(request: NextRequest) {
  try {
    const parsed = await parseJsonBody(
      request,
      createRoomSchema,
      "Konfigurasi room tidak valid.",
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const rateLimit = await checkRateLimit("rooms", getClientIp(request));
    if (!rateLimit.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Terlalu banyak room dibuat. Coba lagi dalam beberapa menit.",
        429,
        { retryAfterSeconds: rateLimit.retryAfterSeconds },
      );
    }

    const authUserId = await getOptionalAuthUserId();
    const config: RoomConfig = {
      ...DEFAULT_ROOM_CONFIG,
      gridCols: parsed.data.gridCols as RoomConfig["gridCols"],
      gridRows: parsed.data.gridRows as RoomConfig["gridRows"],
      frameStyle: parsed.data.frameStyle,
    };

    let inserted: typeof rooms.$inferSelect | undefined;
    for (let attempt = 0; attempt < MAX_CODE_RETRIES; attempt += 1) {
      const code = generateRoomCode();
      try {
        const rows = await db
          .insert(rooms)
          .values({
            code,
            mode: "duo",
            status: "waiting",
            hostUserId: authUserId,
            hostGuestToken: parsed.data.guestToken,
            config,
          })
          .returning();

        inserted = rows[0];
        if (inserted) break;
      } catch (err) {
        if (isUniqueConstraintError(err) && attempt < MAX_CODE_RETRIES - 1) {
          continue;
        }
        throw err;
      }
    }

    if (!inserted) {
      return apiError(
        "INTERNAL_ERROR",
        "Gagal membuat kode room unik. Silakan coba lagi.",
        500,
      );
    }

    const baseUrl = getAppBaseUrl(request);

    return apiOk<CreateRoomResponseData>(
      {
        roomId: inserted.id,
        code: inserted.code,
        mode: inserted.mode as BoothMode,
        status: inserted.status as RoomStatus,
        config: inserted.config,
        joinUrl: `${baseUrl}/room/${inserted.code}`,
        shortUrl: `${baseUrl}/r/${inserted.code}`,
        expiresAt: inserted.expiresAt.toISOString(),
      },
      201,
    );
  } catch (err) {
    console.error("[API] POST /api/rooms error:", err);
    return apiError("INTERNAL_ERROR", "Gagal membuat room baru.", 500);
  }
}
