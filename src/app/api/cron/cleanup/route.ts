import crypto from "node:crypto";
import { or, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import type { CronCleanupResponseData } from "@/lib/api/types";
import { db } from "@/lib/db";
import { photoSessions } from "@/lib/db/schema";
import { deleteStorageObjects } from "@/lib/storage";

type CleanupRpcRow = {
  result:
    | {
        deleted_sessions?: number;
        deleted_stale_uploads?: number;
        deleted_rooms?: number;
        deleted_rate_limits?: number;
      }
    | string;
};

function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");
  if (!secret || !authHeader) return false;

  const expected = `Bearer ${secret}`;
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(authHeader, "utf8");

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return apiError("UNAUTHORIZED", "Token cron tidak valid.", 401);
  }

  try {
    const expiredSessions = await db
      .select({
        photoStripKey: photoSessions.photoStripKey,
        highlightGifKey: photoSessions.highlightGifKey,
        liveStripGifKey: photoSessions.liveStripGifKey,
      })
      .from(photoSessions)
      .where(
        or(
          sql`${photoSessions.expiresAt} <= NOW()`,
          sql`(${photoSessions.status} = 'uploading' AND ${photoSessions.createdAt} <= NOW() - INTERVAL '1 hour')`,
        ),
      );

    const keysToDelete = expiredSessions.flatMap((session) => [
      session.photoStripKey,
      session.highlightGifKey,
      session.liveStripGifKey,
    ]);

    const deletedStorageFiles = await deleteStorageObjects(keysToDelete);

    const rpcRows = await db.execute<CleanupRpcRow>(
      sql`SELECT public.cleanup_expired_duosnap_data() AS result`,
    );

    const rawResult = rpcRows[0]?.result;
    const parsedResult =
      typeof rawResult === "string"
        ? (JSON.parse(rawResult) as Record<string, unknown>)
        : (rawResult ?? {});

    return apiOk<CronCleanupResponseData>({
      deletedStorageFiles,
      deletedSessions: Number(parsedResult.deleted_sessions ?? 0),
      deletedStaleUploads: Number(parsedResult.deleted_stale_uploads ?? 0),
      deletedRooms: Number(parsedResult.deleted_rooms ?? 0),
      deletedRateLimits: Number(parsedResult.deleted_rate_limits ?? 0),
      executedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[API] GET /api/cron/cleanup error:", err);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal menjalankan pembersihan terjadwal.",
      500,
    );
  }
}
