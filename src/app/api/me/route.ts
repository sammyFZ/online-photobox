import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { getGuestTokenFromRequest } from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import type { MeResponseData, UserProfile } from "@/lib/api/types";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function getMetadataString(
  metadata: Record<string, unknown> | undefined,
  key: string,
): string | null {
  const value = metadata?.[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

export async function GET(request: NextRequest) {
  try {
    const guestToken = getGuestTokenFromRequest(request);
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return apiOk<MeResponseData>({
        authenticated: false,
        user: null,
        guestToken,
      });
    }

    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);

    const row = rows[0];
    const metadata = user.user_metadata as Record<string, unknown> | undefined;

    const profile: UserProfile = row
      ? {
          id: row.id,
          email: row.email,
          displayName: row.displayName,
          avatarUrl: row.avatarUrl,
        }
      : {
          id: user.id,
          email: user.email ?? "",
          displayName:
            getMetadataString(metadata, "full_name") ??
            getMetadataString(metadata, "name"),
          avatarUrl: getMetadataString(metadata, "avatar_url"),
        };

    return apiOk<MeResponseData>({
      authenticated: true,
      user: profile,
      guestToken,
    });
  } catch {
    return apiError("INTERNAL_ERROR", "Gagal memuat profil pengguna.", 500);
  }
}
