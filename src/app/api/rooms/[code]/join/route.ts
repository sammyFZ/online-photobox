import { and, eq, isNull, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import {
  formatZodError,
  getClientIp,
  parseJsonBody,
} from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import {
  getOptionalAuthUserId,
  isRoomExpired,
  resolveRoomRole,
} from "@/lib/api/rooms";
import type { JoinRoomResponseData, RoomStatus } from "@/lib/api/types";
import { db } from "@/lib/db";
import { rooms } from "@/lib/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { joinRoomSchema, roomCodeSchema } from "@/lib/validators/roomSchema";

interface JoinRoomRouteContext {
  params: Promise<{ code: string }>;
}

export async function POST(request: NextRequest, context: JoinRoomRouteContext) {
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
      joinRoomSchema,
      "Data gabung room tidak valid.",
    );
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const rateLimit = await checkRateLimit("rooms_join", getClientIp(request));
    if (!rateLimit.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Terlalu banyak percobaan gabung room. Coba lagi sebentar.",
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
        "Room sudah selesai atau ditutup.",
        409,
      );
    }

    const authUserId = await getOptionalAuthUserId();
    const existingRole = resolveRoomRole(room, {
      userId: authUserId,
      guestToken: parsedBody.data.guestToken,
    });

    if (existingRole) {
      return apiOk<JoinRoomResponseData>({
        roomId: room.id,
        code: room.code,
        role: existingRole,
        status: room.status as RoomStatus,
        config: room.config,
        expiresAt: room.expiresAt.toISOString(),
      });
    }

    const nextStatus = room.status === "waiting" ? "active" : room.status;
    const updatedRows = await db
      .update(rooms)
      .set({
        guestGuestToken: parsedBody.data.guestToken,
        guestUserId: authUserId,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(rooms.id, room.id),
          sql`${rooms.expiresAt} > NOW()`,
          isNull(rooms.guestGuestToken),
          isNull(rooms.guestUserId),
        ),
      )
      .returning();

    const updated = updatedRows[0];
    if (!updated) {
      return apiError(
        "ROOM_FULL",
        "Room sudah penuh (maksimal 2 peserta).",
        409,
      );
    }

    return apiOk<JoinRoomResponseData>({
      roomId: updated.id,
      code: updated.code,
      role: "guest",
      status: updated.status as RoomStatus,
      config: updated.config,
      expiresAt: updated.expiresAt.toISOString(),
    });
  } catch (err) {
    console.error("[API] POST /api/rooms/[code]/join error:", err);
    return apiError("INTERNAL_ERROR", "Gagal bergabung ke room.", 500);
  }
}
