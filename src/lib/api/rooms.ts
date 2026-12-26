import crypto from "node:crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BoothRole } from "@/stores/useBoothStore";

// Tanpa karakter ambigu 0/O dan 1/I agar mudah diketik ulang.
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface RoomIdentityRow {
  hostUserId: string | null;
  hostGuestToken: string;
  guestUserId: string | null;
  guestGuestToken: string | null;
}

export function generateRoomCode(): string {
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += ROOM_CODE_ALPHABET[crypto.randomInt(0, ROOM_CODE_ALPHABET.length)];
  }
  return `SNAP-${suffix}`;
}

export function isRoomExpired(
  room: { status: string; expiresAt: Date },
  now: Date = new Date(),
): boolean {
  return room.status === "expired" || room.expiresAt.getTime() <= now.getTime();
}

export function resolveRoomRole(
  room: RoomIdentityRow,
  identity: { userId: string | null; guestToken: string | null },
): BoothRole | null {
  if (
    (identity.userId !== null && room.hostUserId === identity.userId) ||
    (identity.guestToken !== null && room.hostGuestToken === identity.guestToken)
  ) {
    return "host";
  }

  if (
    (identity.userId !== null && room.guestUserId === identity.userId) ||
    (identity.guestToken !== null &&
      room.guestGuestToken !== null &&
      room.guestGuestToken === identity.guestToken)
  ) {
    return "guest";
  }

  return null;
}

export async function getOptionalAuthUserId(): Promise<string | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

export function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; cause?: unknown };
  if (record.code === "23505") return true;
  if (record.cause && typeof record.cause === "object") {
    return (record.cause as { code?: unknown }).code === "23505";
  }
  return false;
}
