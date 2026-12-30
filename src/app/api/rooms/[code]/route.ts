import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import {
  formatZodError,
  getClientIp,
  getGuestTokenFromRequest,
  parseJsonBody,
} from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import {
  getOptionalAuthUserId,
  isRoomExpired,
  resolveRoomRole,
} from "@/lib/api/rooms";
import type {
  RoomInfoResponseData,
  RoomStatus,
  UpdateRoomResponseData,
} from "@/lib/api/types";
import { db } from "@/lib/db";
import { rooms, type RoomConfig } from "@/lib/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { roomCodeSchema, updateRoomSchema } from "@/lib/validators/roomSchema";
import type { BoothMode } from "@/stores/useBoothStore";

interface RoomRouteContext {
  params: Promise<{ code: string }>;
}

export async function GET(request: NextRequest, context: RoomRouteContext) {
  try {
    const { code: rawCode } = await context.params;
    const parsedCode = roomCodeSchema.safeParse(rawCode);
    if (!parsedCode.success) {
      return apiError("VALIDATION_ERROR", "Format kode room tidak valid.", 400, {
        details: formatZodError(parsedCode.error),
      });
    }

    const rateLimit = await checkRateLimit("rooms_lookup", getClientIp(request));
    if (!rateLimit.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Terlalu banyak permintaan cek room. Coba lagi sebentar.",
        429,
        { retryAfterSeconds: rateLimit.retryAfterSeconds },
      );
    }

    const rows = await db
      .select()
      .from(rooms)
      .where(eq(rooms.code, parsedCode.data))
      .limit(1);

    const room = rows[0];
    if (!room) {
      return apiError("NOT_FOUND", "Room tidak ditemukan.", 404);
    }

    if (isRoomExpired(room) || room.status === "closed") {
      return apiError(
        "SESSION_EXPIRED",
        "Room ini sudah berakhir atau kedaluwarsa.",
        410,
      );
    }

    const authUserId = await getOptionalAuthUserId();
    const guestToken = getGuestTokenFromRequest(request);
    const role = resolveRoomRole(room, { userId: authUserId, guestToken });
    const isFull = Boolean(room.guestGuestToken || room.guestUserId);

    return apiOk<RoomInfoResponseData>({
      id: room.id,
      code: room.code,
      mode: room.mode as BoothMode,
      status: room.status as RoomStatus,
      config: room.config,
      participantCount: isFull ? 2 : 1,
      isFull,
      role,
      expiresAt: room.expiresAt.toISOString(),
    });
  } catch (err) {
    console.error("[API] GET /api/rooms/[code] error:", err);
    return apiError("INTERNAL_ERROR", "Gagal memuat informasi room.", 500);
  }
}

export async function PATCH(request: NextRequest, context: RoomRouteContext) {
  try {
    const { code: rawCode } = await context.params;
    const parsedCode = roomCodeSchema.safeParse(rawCode);
    if (!parsedCode.success) {
      return apiError("VALIDATION_ERROR", "Format kode room tidak valid.", 400, {
        details: formatZodError(parsedCode.error),
      });
    }

    const parsedBody = await parseJsonBody(
      request,
      updateRoomSchema,
      "Pembaruan konfigurasi room tidak valid.",
    );
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const rows = await db
      .select()
      .from(rooms)
      .where(eq(rooms.code, parsedCode.data))
      .limit(1);

    const room = rows[0];
    if (!room) {
      return apiError("NOT_FOUND", "Room tidak ditemukan.", 404);
    }

    if (isRoomExpired(room)) {
      return apiError(
        "SESSION_EXPIRED",
        "Room ini sudah kedaluwarsa.",
        410,
      );
    }

    if (room.status === "closed" || room.status === "completed") {
      return apiError(
        "ROOM_CLOSED",
        "Room sudah selesai atau ditutup dan tidak dapat diubah lagi.",
        409,
      );
    }

    const authUserId = await getOptionalAuthUserId();
    const role = resolveRoomRole(room, {
      userId: authUserId,
      guestToken: parsedBody.data.guestToken,
    });

    if (role !== "host") {
      return apiError(
        "FORBIDDEN",
        "Hanya host room yang dapat mengubah konfigurasi.",
        403,
      );
    }

    const patchConfig = parsedBody.data.config;
    const nextConfig: RoomConfig = patchConfig
      ? {
          ...room.config,
          ...patchConfig,
          gridCols: (patchConfig.gridCols ?? room.config.gridCols) as RoomConfig["gridCols"],
          gridRows: (patchConfig.gridRows ?? room.config.gridRows) as RoomConfig["gridRows"],
        }
      : room.config;

    const nextStatus = parsedBody.data.status ?? room.status;
    const updatedAt = new Date();

    const updatedRows = await db
      .update(rooms)
      .set({
        status: nextStatus,
        config: nextConfig,
        updatedAt,
      })
      .where(eq(rooms.id, room.id))
      .returning();

    const updated = updatedRows[0] ?? {
      ...room,
      status: nextStatus,
      config: nextConfig,
      updatedAt,
    };

    return apiOk<UpdateRoomResponseData>({
      id: updated.id,
      code: updated.code,
      status: updated.status as RoomStatus,
      config: updated.config,
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (err) {
    console.error("[API] PATCH /api/rooms/[code] error:", err);
    return apiError("INTERNAL_ERROR", "Gagal memperbarui room.", 500);
  }
}
