-- ============================================================================
-- DuoSnap — Supabase Storage Bucket & RLS Policy
-- Sinkron dengan PRD v1.4, Architecture v1.1, & Database_scheme v1.1
-- ============================================================================

-- 1. Buat / perbarui bucket publik 'duosnap-media' (batas 10 MB, PNG & GIF)
INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'duosnap-media',
  'duosnap-media',
  true,
  10485760,
  ARRAY['image/png', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Policy baca publik untuk objek di bucket 'duosnap-media'
-- (Upload tetap memakai Signed Upload URL dari Next.js API; DELETE lewat service_role)
DROP POLICY IF EXISTS "duosnap_media_public_read" ON storage.objects;
CREATE POLICY "duosnap_media_public_read"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'duosnap-media');
