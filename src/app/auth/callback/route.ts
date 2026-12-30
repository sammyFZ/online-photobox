import { NextResponse, type NextRequest } from "next/server";
import { sanitizeRedirectPath } from "@/lib/api/request";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const safeNext = sanitizeRedirectPath(searchParams.get("next"), "/");
  // Gunakan origin request agar cookie sesi Supabase tetap berada di host yang sama
  // (penting untuk Vercel Preview, localhost, maupun uji LAN mobile).
  const baseUrl = origin;

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=oauth_callback_failed", baseUrl),
      302,
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return NextResponse.redirect(
        new URL("/login?error=oauth_callback_failed", baseUrl),
        302,
      );
    }

    return NextResponse.redirect(new URL(safeNext, baseUrl), 302);
  } catch (err) {
    console.error("[Auth] GET /auth/callback error:", err);
    return NextResponse.redirect(
      new URL("/login?error=oauth_callback_failed", baseUrl),
      302,
    );
  }
}
