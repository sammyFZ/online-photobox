-- ============================================================================
-- DuoSnap — Security RLS Hardening (Audit Fix: CRITICAL-1 & CRITICAL-2)
-- 1) Menutup enumerasi publik seluruh photo_sessions lewat PostgREST anon key.
--    (Next.js API sudah membaca lewat Drizzle server-side.)
-- 2) Menutup directory listing publik storage.objects pada bucket duosnap-media.
--    (Bucket public=true tetap melayani direct public URL per file tanpa policy SELECT.)
-- ============================================================================

DROP POLICY IF EXISTS "photo_sessions_select_active" ON public.photo_sessions;
DROP POLICY IF EXISTS "duosnap_media_public_read" ON storage.objects;
