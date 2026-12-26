import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import {
  formatZodError,
  getAppBaseUrl,
  getGuestTokenFromRequest,
} from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import { getOptionalAuthUserId } from "@/lib/api/rooms";
import { computeRemainingDays, isSessionExpired } from "@/lib/api/sessions";
import type {
  DeleteSessionResponseData,
  SessionDetailResponseData,
} from "@/lib/api/types";
import type { FrameStyleId } from "@/lib/canvas/frame-styles";
import type { GridCols, GridRows } from "@/lib/canvas/grid-layout";
import { db } from "@/lib/db";
import { photoSessions, rooms, sessionParticipants } from "@/lib/db/schema";
import { deleteStorageObjects, getPublicMediaUrl } from "@/lib/storage";
import { sessionIdSchema } from "@/lib/validators/sessionSchema";
import type { BoothMode } from "@/stores/useBoothStore";

interface SessionRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: SessionRouteContext) {
  try {
    const { id: rawId } = await context.params;
    const parsedId = sessionIdSchema.safeParse(rawId);
    if (!parsedId.success) {
      return apiError("VALIDATION_ERROR", "Format sessionId tidak valid.", 400, {
        details: formatZodError(parsedId.error),
      });
    }

    const rows = await db
      .select({
        session: photoSessions,
        roomCode: rooms.code,
      })
      .from(photoSessions)
      .leftJoin(rooms, eq(photoSessions.roomId, rooms.id))
      .where(eq(photoSessions.id, parsedId.data))
      .limit(1);

    const row = rows[0];
    if (!row || row.session.status !== "ready") {
      return apiError("NOT_FOUND", "Hasil sesi foto tidak ditemukan.", 404);
    }

    const { session, roomCode } = row;
    if (isSessionExpired(session.expiresAt)) {
      return apiError(
        "SESSION_EXPIRED",
        "Foto ini telah melewati batas penyimpanan 7 hari dan sudah dihapus otomatis.",
        410,
      );
    }

    const authUserId = await getOptionalAuthUserId();
    const guestToken = getGuestTokenFromRequest(request);

    const participants = await db
      .select()
      .from(sessionParticipants)
      .where(eq(sessionParticipants.sessionId, session.id));

    const matchedByUser =
      authUserId !== null &&
      participants.some((participant) => participant.userId === authUserId);

    const isOwner =
      matchedByUser ||
      (guestToken !== null &&
        participants.some(
          (participant) => participant.guestToken === guestToken,
        ));

    const canClaim =
      !matchedByUser &&
      guestToken !== null &&
      participants.some(
        (participant) =>
          participant.guestToken === guestToken && participant.userId === null,
      );

    const baseUrl = getAppBaseUrl(request);

    return apiOk<SessionDetailResponseData>({
      id: session.id,
      mode: session.mode as BoothMode,
      roomCode: roomCode ?? null,
      gridCols: session.gridCols as GridCols,
      gridRows: session.gridRows as GridRows,
      poseCount: session.poseCount,
      frameStyle: session.frameStyle as FrameStyleId,
      backgroundId: session.backgroundId,
      urls: {
        strip: getPublicMediaUrl(session.photoStripKey),
        highlightGif: getPublicMediaUrl(session.highlightGifKey),
        liveStripGif: getPublicMediaUrl(session.liveStripGifKey),
      },
      shareUrl: `${baseUrl}/s/${session.id}`,
      shortUrl: roomCode ? `${baseUrl}/r/${roomCode}` : null,
      highlightGifDurationMs: session.highlightGifDurationMs,
      liveStripGifDurationMs: session.liveStripGifDurationMs,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      remainingDays: computeRemainingDays(session.expiresAt),
      isOwner,
      canClaim,
    });
  } catch (err) {
    console.error("[API] GET /api/sessions/[id] error:", err);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal memuat hasil sesi foto.",
      500,
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: SessionRouteContext,
) {
  try {
    const { id: rawId } = await context.params;
    const parsedId = sessionIdSchema.safeParse(rawId);
    if (!parsedId.success) {
      return apiError("VALIDATION_ERROR", "Format sessionId tidak valid.", 400, {
        details: formatZodError(parsedId.error),
      });
    }

    const authUserId = await getOptionalAuthUserId();
    const guestToken = getGuestTokenFromRequest(request);
    if (!authUserId && !guestToken) {
      return apiError(
        "UNAUTHORIZED",
        "Silakan masuk akun atau sertakan guest token untuk menghapus sesi.",
        401,
      );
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

    const participants = await db
      .select()
      .from(sessionParticipants)
      .where(eq(sessionParticipants.sessionId, session.id));

    const isParticipant = participants.some(
      (participant) =>
        (authUserId !== null && participant.userId === authUserId) ||
        (guestToken !== null && participant.guestToken === guestToken),
    );

    if (!isParticipant) {
      return apiError("FORBIDDEN", "Akses ditolak.", 403);
    }

    await deleteStorageObjects([
      session.photoStripKey,
      session.highlightGifKey,
      session.liveStripGifKey,
    ]);

    await db.delete(photoSessions).where(eq(photoSessions.id, session.id));

    return apiOk<DeleteSessionResponseData>({
      deleted: true,
      sessionId: session.id,
    });
  } catch (err) {
    console.error("[API] DELETE /api/sessions/[id] error:", err);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal menghapus sesi foto.",
      500,
    );
  }
}
