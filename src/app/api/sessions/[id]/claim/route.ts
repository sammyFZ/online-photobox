import { and, eq, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { formatZodError, parseJsonBody } from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import { isUniqueConstraintError } from "@/lib/api/rooms";
import { isSessionExpired } from "@/lib/api/sessions";
import type { ClaimSessionResponseData } from "@/lib/api/types";
import { db } from "@/lib/db";
import { photoSessions, sessionParticipants } from "@/lib/db/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  claimSessionSchema,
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
      claimSessionSchema,
      "Data klaim sesi tidak valid.",
    );
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return apiError(
        "UNAUTHORIZED",
        "Silakan masuk akun terlebih dahulu untuk menyimpan sesi ke riwayat.",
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

    if (session.status === "deleted" || isSessionExpired(session.expiresAt)) {
      return apiError(
        "SESSION_EXPIRED",
        "Foto ini telah melewati batas penyimpanan 7 hari dan sudah dihapus otomatis.",
        410,
      );
    }

    const participantRows = await db
      .select()
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.sessionId, session.id),
          eq(sessionParticipants.guestToken, parsedBody.data.guestToken),
        ),
      )
      .limit(1);

    const participant = participantRows[0];
    if (!participant) {
      return apiError(
        "NOT_FOUND",
        "Data peserta sesi tidak ditemukan untuk token ini.",
        404,
      );
    }

    if (participant.userId === user.id) {
      return apiOk<ClaimSessionResponseData>({
        claimed: true,
        sessionId: session.id,
      });
    }

    if (participant.userId !== null) {
      return apiError(
        "FORBIDDEN",
        "Sesi ini sudah diklaim oleh akun lain.",
        403,
      );
    }

    try {
      const updated = await db
        .update(sessionParticipants)
        .set({ userId: user.id })
        .where(
          and(
            eq(sessionParticipants.id, participant.id),
            isNull(sessionParticipants.userId),
          ),
        )
        .returning({ id: sessionParticipants.id });

      if (updated.length === 0) {
        return apiError(
          "FORBIDDEN",
          "Sesi ini sudah diklaim oleh akun lain.",
          403,
        );
      }
    } catch (updateErr) {
      if (isUniqueConstraintError(updateErr)) {
        return apiOk<ClaimSessionResponseData>({
          claimed: true,
          sessionId: session.id,
        });
      }
      throw updateErr;
    }

    return apiOk<ClaimSessionResponseData>({
      claimed: true,
      sessionId: session.id,
    });
  } catch (err) {
    console.error("[API] POST /api/sessions/[id]/claim error:", err);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal mengklaim sesi foto.",
      500,
    );
  }
}
