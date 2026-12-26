import type { NextRequest } from "next/server";
import { loadUserProfile } from "@/lib/api/auth";
import { getGuestTokenFromRequest } from "@/lib/api/request";
import { apiError, apiOk } from "@/lib/api/response";
import type { MeResponseData } from "@/lib/api/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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

    const profile = await loadUserProfile(user);

    return apiOk<MeResponseData>({
      authenticated: true,
      user: profile,
      guestToken,
    });
  } catch (err) {
    console.error("[API] GET /api/me error:", err);
    return apiError("INTERNAL_ERROR", "Gagal memuat profil pengguna.", 500);
  }
}
