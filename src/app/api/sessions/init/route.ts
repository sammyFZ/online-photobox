import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { getClientIp, parseJsonBody } from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import {
  getOptionalAuthUserId,
  isRoomExpired,
  resolveRoomRole,
} from "@/lib/api/rooms";
import { generateSessionId } from "@/lib/api/sessions";
import type { InitSessionResponseData } from "@/lib/api/types";
import { db } from "@/lib/db";
import { photoSessions, rooms, sessionParticipants } from "@/lib/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { buildSessionMediaKeys, createSessionUploadUrls } from "@/lib/storage";
import { initSessionSchema } from "@/lib/validators/sessionSchema";

export async function POST(request: NextRequest) {
  try {
    const parsed = await parseJsonBody(
      request,
      initSessionSchema,
      "Konfigurasi sesi foto tidak valid.",
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const rateLimit = await checkRateLimit("sessions_init", getClientIp(request));
    if (!rateLimit.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Terlalu banyak sesi foto dibuat. Coba lagi dalam beberapa menit.",
        429,
        { retryAfterSeconds: rateLimit.retryAfterSeconds },
      );
    }

    const data = parsed.data;
    const authUserId = await getOptionalAuthUserId();
    let room: typeof rooms.$inferSelect | undefined;

    if (data.mode === "duo") {
      const roomRows = await db
        .select()
        .from(rooms)
        .where(eq(rooms.id, data.roomId!))
        .limit(1);

      room = roomRows[0];
      if (!room) {
        return apiError("NOT_FOUND", "Room tidak ditemukan.", 404);
      }

      if (isRoomExpired(room)) {
        return apiError("SESSION_EXPIRED", "Room ini sudah kedaluwarsa.", 410);
      }

      if (room.status === "closed") {
        return apiError(
          "ROOM_CLOSED",
          "Room sudah ditutup dan tidak dapat menyimpan sesi baru.",
          409,
        );
      }

      const role = resolveRoomRole(room, {
        userId: authUserId,
        guestToken: data.guestToken,
      });

      if (role !== "host") {
        return apiError(
          "FORBIDDEN",
          "Hanya host room yang dapat menyimpan sesi mode duo.",
          403,
        );
      }
    }

    const sessionId = generateSessionId();
    const keys = buildSessionMediaKeys(sessionId);

    const participantValues: (typeof sessionParticipants.$inferInsert)[] = [
      {
        sessionId,
        userId: authUserId,
        guestToken: data.guestToken,
        role: "host",
      },
    ];

    if (data.mode === "duo" && room && (room.guestUserId || room.guestGuestToken)) {
      const isSameAsHost =
        (room.guestUserId !== null && room.guestUserId === authUserId) ||
        (room.guestGuestToken !== null && room.guestGuestToken === data.guestToken);

      if (!isSameAsHost) {
        participantValues.push({
          sessionId,
          userId: room.guestUserId,
          guestToken: room.guestGuestToken,
          role: "guest",
        });
      }
    }

    const createdSession = await db.transaction(async (tx) => {
      const insertedRows = await tx
        .insert(photoSessions)
        .values({
          id: sessionId,
          roomId: data.roomId ?? null,
          mode: data.mode,
          gridCols: data.gridCols,
          gridRows: data.gridRows,
          poseCount: data.poseCount,
          frameStyle: data.frameStyle,
          backgroundId: data.backgroundId,
          photoStripKey: keys.strip,
          highlightGifKey: keys.highlightGif,
          liveStripGifKey: keys.liveStripGif,
          highlightGifDurationMs: data.highlightGifDurationMs,
          liveStripGifDurationMs: data.liveStripGifDurationMs,
          status: "uploading",
        })
        .returning();

      const sessionRow = insertedRows[0];
      if (!sessionRow) {
        return null;
      }

      await tx.insert(sessionParticipants).values(participantValues);
      return sessionRow;
    });

    if (!createdSession) {
      return apiError(
        "INTERNAL_ERROR",
        "Gagal menginisialisasi sesi foto.",
        500,
      );
    }

    let uploadBundle: Awaited<ReturnType<typeof createSessionUploadUrls>>;
    try {
      uploadBundle = await createSessionUploadUrls(createdSession.id);
    } catch (storageErr) {
      await db
        .delete(photoSessions)
        .where(eq(photoSessions.id, createdSession.id))
        .catch(() => {});
      throw storageErr;
    }

    return apiOk<InitSessionResponseData>(
      {
        sessionId: createdSession.id,
        bucket: uploadBundle.bucket,
        uploads: uploadBundle.uploads,
        uploadExpiresInSec: uploadBundle.uploadExpiresInSec,
        expiresAt: createdSession.expiresAt.toISOString(),
      },
      201,
    );
  } catch (err) {
    console.error("[API] POST /api/sessions/init error:", err);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal menginisialisasi sesi foto.",
      500,
    );
  }
}
