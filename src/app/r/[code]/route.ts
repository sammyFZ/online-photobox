import { and, desc, eq, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getAppBaseUrl } from "@/lib/api/request";
import { isRoomExpired } from "@/lib/api/rooms";
import { db } from "@/lib/db";
import { photoSessions, rooms } from "@/lib/db/schema";
import { roomCodeSchema } from "@/lib/validators/roomSchema";

interface ShortLinkContext {
  params: Promise<{ code: string }>;
}

const GONE_MESSAGE = "Tautan tidak ditemukan atau sudah kedaluwarsa.";

export async function GET(request: NextRequest, context: ShortLinkContext) {
  try {
    const { code: rawCode } = await context.params;
    const parsedCode = roomCodeSchema.safeParse(rawCode);
    if (!parsedCode.success) {
      return new NextResponse(GONE_MESSAGE, { status: 410 });
    }

    const roomRows = await db
      .select()
      .from(rooms)
      .where(eq(rooms.code, parsedCode.data))
      .limit(1);

    const room = roomRows[0];
    if (!room) {
      return new NextResponse(GONE_MESSAGE, { status: 410 });
    }

    const baseUrl = getAppBaseUrl(request);

    const latestSessions = await db
      .select({ id: photoSessions.id })
      .from(photoSessions)
      .where(
        and(
          eq(photoSessions.roomId, room.id),
          eq(photoSessions.status, "ready"),
          sql`${photoSessions.expiresAt} > NOW()`,
        ),
      )
      .orderBy(desc(photoSessions.createdAt))
      .limit(1);

    const latestSession = latestSessions[0];
    if (latestSession) {
      return NextResponse.redirect(
        new URL(`/s/${latestSession.id}`, baseUrl),
        302,
      );
    }

    if (!isRoomExpired(room) && room.status !== "closed") {
      return NextResponse.redirect(
        new URL(`/room/${room.code}`, baseUrl),
        302,
      );
    }

    return new NextResponse(GONE_MESSAGE, { status: 410 });
  } catch (err) {
    console.error("[Route] GET /r/[code] error:", err);
    return new NextResponse("Terjadi kesalahan saat membuka tautan.", {
      status: 500,
    });
  }
}
