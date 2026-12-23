import { and, count, desc, eq, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { loadUserProfile } from "@/lib/api/auth";
import { formatZodError, getAppBaseUrl } from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import { computeRemainingDays } from "@/lib/api/sessions";
import type {
  HistoryResponseData,
  HistorySessionItem,
} from "@/lib/api/types";
import type { FrameStyleId } from "@/lib/canvas/frame-styles";
import type { GridCols, GridRows } from "@/lib/canvas/grid-layout";
import { db } from "@/lib/db";
import {
  photoSessions,
  rooms,
  sessionParticipants,
} from "@/lib/db/schema";
import { getPublicMediaUrl } from "@/lib/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { historyQuerySchema } from "@/lib/validators/sessionSchema";
import type { BoothMode, BoothRole } from "@/stores/useBoothStore";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return apiError(
        "UNAUTHORIZED",
        "Silakan masuk akun untuk melihat riwayat 7 hari.",
        401,
      );
    }

    const { searchParams } = request.nextUrl;
    const parsedQuery = historyQuerySchema.safeParse({
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
      mode: searchParams.get("mode") ?? undefined,
    });

    if (!parsedQuery.success) {
      return apiError("VALIDATION_ERROR", "Parameter riwayat tidak valid.", 400, {
        details: formatZodError(parsedQuery.error),
      });
    }

    const { page, limit, mode } = parsedQuery.data;
    const offset = (page - 1) * limit;

    const profile = await loadUserProfile(user);

    const conditions = [
      eq(sessionParticipants.userId, user.id),
      eq(photoSessions.status, "ready"),
      sql`${photoSessions.expiresAt} > NOW()`,
    ];
    if (mode !== "all") {
      conditions.push(eq(photoSessions.mode, mode));
    }
    const whereClause = and(...conditions);

    const countRows = await db
      .select({ total: count() })
      .from(photoSessions)
      .innerJoin(
        sessionParticipants,
        eq(photoSessions.id, sessionParticipants.sessionId),
      )
      .where(whereClause);

    const total = Number(countRows[0]?.total ?? 0);
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    const rows = await db
      .select({
        session: photoSessions,
        role: sessionParticipants.role,
        roomCode: rooms.code,
      })
      .from(photoSessions)
      .innerJoin(
        sessionParticipants,
        eq(photoSessions.id, sessionParticipants.sessionId),
      )
      .leftJoin(rooms, eq(photoSessions.roomId, rooms.id))
      .where(whereClause)
      .orderBy(desc(photoSessions.createdAt))
      .limit(limit)
      .offset(offset);

    const baseUrl = getAppBaseUrl(request);
    const sessions: HistorySessionItem[] = rows.map((row) => ({
      id: row.session.id,
      roomCode: row.roomCode ?? null,
      mode: row.session.mode as BoothMode,
      role: row.role as BoothRole,
      gridCols: row.session.gridCols as GridCols,
      gridRows: row.session.gridRows as GridRows,
      poseCount: row.session.poseCount,
      frameStyle: row.session.frameStyle as FrameStyleId,
      backgroundId: row.session.backgroundId,
      thumbnailUrl: getPublicMediaUrl(row.session.photoStripKey),
      shareUrl: `${baseUrl}/s/${row.session.id}`,
      shortUrl: row.roomCode ? `${baseUrl}/r/${row.roomCode}` : null,
      createdAt: row.session.createdAt.toISOString(),
      expiresAt: row.session.expiresAt.toISOString(),
      remainingDays: computeRemainingDays(row.session.expiresAt),
    }));

    return apiOk<HistoryResponseData>({
      user: profile,
      sessions,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (err) {
    console.error("[API] GET /api/history error:", err);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal memuat riwayat sesi foto.",
      500,
    );
  }
}
