import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import {
  formatZodError,
  getAppBaseUrl,
  parseJsonBody,
} from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import { getOptionalAuthUserId } from "@/lib/api/rooms";
import { isSessionExpired } from "@/lib/api/sessions";
import type { CompleteSessionResponseData } from "@/lib/api/types";
import { db } from "@/lib/db";
import { photoSessions, rooms, sessionParticipants } from "@/lib/db/schema";
import { deleteStorageObjects, verifySessionFilesExist } from "@/lib/storage";
import {
  completeSessionSchema,
  sessionIdSchema,
} from "@/lib/validators/sessionSchema";

interface SessionRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: SessionRouteContext) {
  try {
    const { id: rawId } = await context.params;
    const parsedId = sessionIdSchema.safeParse(rawId);
    if (!parsedId.success) {
      return apiError("VALIDATION_ERROR", "Format sessionId tidak valid.", 400, {
        details: formatZodError(parsedId.error),
      });
    }

    const parsedBody = await parseJsonBody(
      request,
      completeSessionSchema,
      "Payload konfirmasi sesi tidak valid.",
    );
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const sessionRows = await db
      .select()
      .from(photoSessions)
      .where(eq(photoSessions.id, parsedId.data))
      .limit(1);

    const session = sessionRows[0];
    if (!session) {
      return apiError("NOT_FOUND", "Sesi foto tidak ditemukan.", 404);
    }

    if (session.status === "deleted" || isSessionExpired(session.expiresAt)) {
      return apiError(
        "SESSION_EXPIRED",
        "Sesi foto ini telah melewati batas penyimpanan 7 hari.",
        410,
      );
    }

    const authUserId = await getOptionalAuthUserId();
    const participants = await db
      .select()
      .from(sessionParticipants)
      .where(eq(sessionParticipants.sessionId, session.id));

    const isHost = participants.some(
      (participant) =>
        participant.role === "host" &&
        ((authUserId !== null && participant.userId === authUserId) ||
          participant.guestToken === parsedBody.data.guestToken),
    );

    if (!isHost) {
      return apiError(
        "FORBIDDEN",
        "Hanya host sesi yang dapat menyelesaikan upload.",
        403,
      );
    }

    const baseUrl = getAppBaseUrl(request);

    if (session.status === "ready") {
      let shortUrl: string | null = null;
      if (session.roomId) {
        const roomRows = await db
          .select({ code: rooms.code })
          .from(rooms)
          .where(eq(rooms.id, session.roomId))
          .limit(1);
        const roomCode = roomRows[0]?.code;
        if (roomCode) {
          shortUrl = `${baseUrl}/r/${roomCode}`;
        }
      }

      return apiOk<CompleteSessionResponseData>({
        sessionId: session.id,
        shareUrl: `${baseUrl}/s/${session.id}`,
        shortUrl,
        expiresAt: session.expiresAt.toISOString(),
      });
    }

    const verification = await verifySessionFilesExist(session.id);
    if (!verification.ok) {
      const rejectedFiles = Array.from(
        new Set([...verification.oversized, ...verification.invalidType]),
      );
      if (rejectedFiles.length > 0) {
        const rejectedKeys = rejectedFiles.map(
          (fileName) => `sessions/${session.id}/${fileName}`,
        );
        await deleteStorageObjects(rejectedKeys).catch((cleanupErr) => {
          console.error(
            "[API] Gagal membersihkan file invalid di storage:",
            cleanupErr,
          );
        });
      }
      return apiError(
        "MEDIA_UPLOAD_INCOMPLETE",
        "Sebagian file hasil foto belum masuk ke penyimpanan. Silakan coba simpan ulang.",
        422,
      );
    }

    await db
      .update(photoSessions)
      .set({ status: "ready" })
      .where(eq(photoSessions.id, session.id));

    let shortUrl: string | null = null;

    if (session.roomId) {
      // Perpanjang expiresAt room mengikuti retensi 7 hari sesi agar short-link /r/[code]
      // dan badge kode room di /history tetap aktif selama 7 hari penuh.
      const updatedRooms = await db
        .update(rooms)
        .set({
          status: "completed",
          expiresAt: session.expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, session.roomId))
        .returning({ code: rooms.code });

      const roomCode = updatedRooms[0]?.code;
      if (roomCode) {
        shortUrl = `${baseUrl}/r/${roomCode}`;
      }
    }

    return apiOk<CompleteSessionResponseData>({
      sessionId: session.id,
      shareUrl: `${baseUrl}/s/${session.id}`,
      shortUrl,
      expiresAt: session.expiresAt.toISOString(),
    });
  } catch (err) {
    console.error("[API] POST /api/sessions/[id]/complete error:", err);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal menyelesaikan sesi foto.",
      500,
    );
  }
}
