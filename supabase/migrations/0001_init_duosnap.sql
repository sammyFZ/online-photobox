-- ============================================================================
-- DuoSnap — Supabase (PostgreSQL 15+) Full Database Schema & Functions
-- Versi: 1.0 (Sinkron dengan PRD v1.3, DESIGN.md v1.3, & Architecture.md v1.0)
-- Cara pakai: Jalankan langsung di Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 2. Utility Trigger Function: Auto-update kolom updated_at
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. Tabel: public.users (Sinkron dengan Supabase auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Trigger otomatis saat user mendaftar lewat Google OAuth / Email + Password
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      NEW.raw_user_meta_data ->> 'display_name',
      split_part(COALESCE(NEW.email, ''), '@', 1)
    ),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    display_name = COALESCE(EXCLUDED.display_name, public.users.display_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.users.avatar_url),
    updated_at = NOW();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 4. Tabel: public.rooms (Room Kolaborasi Duo, aktif sementara 4 jam)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(12) UNIQUE NOT NULL,
  mode VARCHAR(10) NOT NULL DEFAULT 'duo',
  host_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  host_guest_token VARCHAR(64) NOT NULL,
  guest_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  guest_guest_token VARCHAR(64),
  status VARCHAR(24) NOT NULL DEFAULT 'waiting',
  config JSONB NOT NULL DEFAULT '{
    "gridCols": 2,
    "gridRows": 2,
    "frameStyle": "classic-pink",
    "bgType": "motif",
    "bgValue": "sakura-dots",
    "filter": "normal",
    "swapPositions": false,
    "countdownSec": 5,
    "sessionLimitSec": 300
  }'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '4 hours'),

  CONSTRAINT chk_rooms_code_format CHECK (code ~ '^SNAP-[A-Z2-9]{4}$'),
  CONSTRAINT chk_rooms_mode CHECK (mode IN ('solo', 'duo')),
  CONSTRAINT chk_rooms_status CHECK (
    status IN (
      'waiting',
      'active',
      'capturing',
      'selecting_background',
      'processing',
      'completed',
      'closed',
      'expired'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_rooms_code ON public.rooms(code);
CREATE INDEX IF NOT EXISTS idx_rooms_expires_at ON public.rooms(expires_at);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON public.rooms(status);

DROP TRIGGER IF EXISTS trg_rooms_updated_at ON public.rooms;
CREATE TRIGGER trg_rooms_updated_at
  BEFORE UPDATE ON public.rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. Tabel: public.photo_sessions (Hasil PNG + Dual-GIF, Retensi 7 Hari)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.photo_sessions (
  id VARCHAR(16) PRIMARY KEY,
  room_id UUID REFERENCES public.rooms(id) ON DELETE SET NULL,
  mode VARCHAR(10) NOT NULL,

  -- Dimensi Grid Dinamis (min 1x1, maks 2x3)
  grid_cols INT NOT NULL,
  grid_rows INT NOT NULL,
  pose_count INT NOT NULL,

  -- Template Bingkai (6 preset Stitch) & Latar Langkah 3 (10 preset atau #RRGGBB)
  frame_style VARCHAR(30) NOT NULL DEFAULT 'classic-pink',
  background_id VARCHAR(40) NOT NULL DEFAULT 'sakura-dots',

  -- Object Storage Keys di Cloudflare R2 (tanpa binary di PostgreSQL)
  photo_strip_key TEXT NOT NULL,
  highlight_gif_key TEXT NOT NULL,
  live_strip_gif_key TEXT NOT NULL,

  -- Validasi Keras Durasi Dual-GIF (maksimal 5000 ms)
  highlight_gif_duration_ms INT NOT NULL,
  live_strip_gif_duration_ms INT NOT NULL,

  status VARCHAR(20) NOT NULL DEFAULT 'uploading',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),

  CONSTRAINT chk_sessions_mode CHECK (mode IN ('solo', 'duo')),
  CONSTRAINT chk_sessions_grid_cols CHECK (grid_cols BETWEEN 1 AND 2),
  CONSTRAINT chk_sessions_grid_rows CHECK (grid_rows BETWEEN 1 AND 3),
  CONSTRAINT chk_sessions_pose_count CHECK (
    pose_count BETWEEN 1 AND 6 AND pose_count = grid_cols * grid_rows
  ),
  CONSTRAINT chk_sessions_frame_style CHECK (
    frame_style IN (
      'classic-pink',
      'y2k-checkered',
      'sakura-stripes',
      'arcade-gold',
      'mint-soda',
      'minimal-berry'
    )
  ),
  CONSTRAINT chk_sessions_background_id CHECK (
    background_id IN (
      'sakura-dots',
      'checker-pink',
      'arcade-grid',
      'starry-night',
      'sunset-sky',
      'butter-yellow',
      'fresh-mint',
      'sakura-pink',
      'soft-sakura',
      'studio-white'
    )
    OR background_id ~ '^#[0-9A-Fa-f]{6}$'
  ),
  CONSTRAINT chk_sessions_highlight_gif_duration CHECK (
    highlight_gif_duration_ms > 0 AND highlight_gif_duration_ms <= 5000
  ),
  CONSTRAINT chk_sessions_live_strip_gif_duration CHECK (
    live_strip_gif_duration_ms > 0 AND live_strip_gif_duration_ms <= 5000
  ),
  CONSTRAINT chk_sessions_status CHECK (status IN ('uploading', 'ready', 'deleted'))
);

CREATE INDEX IF NOT EXISTS idx_photo_sessions_expires_at
  ON public.photo_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_photo_sessions_status_created
  ON public.photo_sessions(status, created_at);
CREATE INDEX IF NOT EXISTS idx_photo_sessions_room_created
  ON public.photo_sessions(room_id, created_at DESC)
  WHERE room_id IS NOT NULL;

-- ============================================================================
-- 6. Tabel: public.session_participants (Relasi Host & Guest ke Riwayat 7 Hari)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.session_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id VARCHAR(16) NOT NULL REFERENCES public.photo_sessions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  guest_token VARCHAR(64),
  role VARCHAR(10) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_participants_identity CHECK (
    user_id IS NOT NULL OR guest_token IS NOT NULL
  ),
  CONSTRAINT chk_participants_role CHECK (role IN ('host', 'guest')),
  CONSTRAINT uq_participants_session_user UNIQUE (session_id, user_id),
  CONSTRAINT uq_participants_session_guest UNIQUE (session_id, guest_token)
);

CREATE INDEX IF NOT EXISTS idx_session_participants_user_id
  ON public.session_participants(user_id)
  WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_session_participants_guest_token
  ON public.session_participants(guest_token)
  WHERE guest_token IS NOT NULL;

-- ============================================================================
-- 7. Tabel: public.api_rate_limits (Rate-Limit Atomik Tanpa Redis)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  rate_key VARCHAR(128) PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_count INT NOT NULL DEFAULT 1,

  CONSTRAINT chk_rate_limits_count CHECK (request_count >= 1)
);

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_window
  ON public.api_rate_limits(window_start);

-- ============================================================================
-- 8. Fungsi Atomik: Rate Limiter (dipanggil Next.js API Route via Drizzle/RPC)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_rate_key VARCHAR(128),
  p_limit INT,
  p_window_seconds INT DEFAULT 3600
)
RETURNS TABLE (
  allowed BOOLEAN,
  current_count INT,
  retry_after_seconds INT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_window INTERVAL := make_interval(secs => p_window_seconds);
  v_window_start TIMESTAMPTZ;
  v_count INT;
BEGIN
  INSERT INTO public.api_rate_limits (rate_key, window_start, request_count)
  VALUES (p_rate_key, v_now, 1)
  ON CONFLICT (rate_key) DO UPDATE
  SET
    window_start = CASE
      WHEN public.api_rate_limits.window_start <= (v_now - v_window) THEN v_now
      ELSE public.api_rate_limits.window_start
    END,
    request_count = CASE
      WHEN public.api_rate_limits.window_start <= (v_now - v_window) THEN 1
      ELSE public.api_rate_limits.request_count + 1
    END
  RETURNING public.api_rate_limits.window_start, public.api_rate_limits.request_count
  INTO v_window_start, v_count;

  allowed := v_count <= p_limit;
  current_count := v_count;
  retry_after_seconds := CASE
    WHEN v_count <= p_limit THEN 0
    ELSE GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_window_start + v_window) - v_now)))::INT)
  END;

  RETURN NEXT;
END;
$$;

-- ============================================================================
-- 9. Fungsi Pembersihan Harian (dipanggil Vercel Cron /api/cron/cleanup)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.cleanup_expired_duosnap_data()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_sessions INT := 0;
  v_deleted_stale_uploads INT := 0;
  v_deleted_rooms INT := 0;
  v_deleted_rate_limits INT := 0;
BEGIN
  -- 1. Hapus photo_sessions yang melewati batas retensi 7 hari (CASCADE ke session_participants)
  DELETE FROM public.photo_sessions
  WHERE expires_at <= NOW();
  GET DIAGNOSTICS v_deleted_sessions = ROW_COUNT;

  -- 2. Hapus photo_sessions yang gagal/terhenti di status 'uploading' lebih dari 1 jam
  DELETE FROM public.photo_sessions
  WHERE status = 'uploading'
    AND created_at <= (NOW() - INTERVAL '1 hour');
  GET DIAGNOSTICS v_deleted_stale_uploads = ROW_COUNT;

  -- 3. Hapus rooms sementara yang melewati masa aktif 4 jam
  DELETE FROM public.rooms
  WHERE expires_at <= NOW();
  GET DIAGNOSTICS v_deleted_rooms = ROW_COUNT;

  -- 4. Bersihkan log rate-limit yang sudah lebih dari 2 jam
  DELETE FROM public.api_rate_limits
  WHERE window_start <= (NOW() - INTERVAL '2 hours');
  GET DIAGNOSTICS v_deleted_rate_limits = ROW_COUNT;

  RETURN jsonb_build_object(
    'deleted_sessions', v_deleted_sessions,
    'deleted_stale_uploads', v_deleted_stale_uploads,
    'deleted_rooms', v_deleted_rooms,
    'deleted_rate_limits', v_deleted_rate_limits,
    'executed_at', NOW()
  );
END;
$$;

-- ============================================================================
-- 10. Row Level Security (RLS) Policies
-- Catatan: Next.js API Route (Drizzle / service_role) tetap melewati RLS untuk
-- mutasi tervalidasi, sedangkan akses langsung dari browser dibatasi ketat.
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

-- Policy: public.users (User hanya boleh melihat & mengedit profil sendiri)
DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own"
  ON public.users
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own"
  ON public.users
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Policy: public.photo_sessions (Publik hanya boleh baca sesi 'ready' yg belum expired)
DROP POLICY IF EXISTS "photo_sessions_select_active" ON public.photo_sessions;
CREATE POLICY "photo_sessions_select_active"
  ON public.photo_sessions
  FOR SELECT
  TO anon, authenticated
  USING (status = 'ready' AND expires_at > NOW());

-- Policy: public.session_participants (User login hanya boleh baca riwayat miliknya)
DROP POLICY IF EXISTS "session_participants_select_own" ON public.session_participants;
CREATE POLICY "session_participants_select_own"
  ON public.session_participants
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Policy: public.rooms & public.api_rate_limits
-- Sengaja tanpa policy publik (DENY ALL untuk anon/authenticated);
-- seluruh akses wajib melalui Next.js API Route Handlers (Zod + Rate Limit).

-- Batasi eksekusi fungsi sensitif agar tidak bisa dipanggil langsung oleh anon/authenticated
REVOKE ALL ON FUNCTION public.check_rate_limit(VARCHAR, INT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cleanup_expired_duosnap_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(VARCHAR, INT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_duosnap_data() TO service_role;