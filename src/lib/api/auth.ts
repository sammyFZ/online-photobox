import { eq } from "drizzle-orm";
import type { UserProfile } from "@/lib/api/types";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

interface AuthUserLike {
  id: string;
  email?: string | null;
  user_metadata?: unknown;
}

function getMetadataString(
  metadata: Record<string, unknown> | undefined,
  key: string,
): string | null {
  const value = metadata?.[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

/**
 * Memuat profil user dari public.users dengan fallback ke user_metadata Supabase Auth.
 */
export async function loadUserProfile(
  authUser: AuthUserLike,
): Promise<UserProfile> {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
    })
    .from(users)
    .where(eq(users.id, authUser.id))
    .limit(1);

  const row = rows[0];
  if (row) {
    return {
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
    };
  }

  const metadata =
    authUser.user_metadata && typeof authUser.user_metadata === "object"
      ? (authUser.user_metadata as Record<string, unknown>)
      : undefined;

  return {
    id: authUser.id,
    email: authUser.email ?? "",
    displayName:
      getMetadataString(metadata, "full_name") ??
      getMetadataString(metadata, "name"),
    avatarUrl: getMetadataString(metadata, "avatar_url"),
  };
}
