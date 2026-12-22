-- ============================================================================
-- DuoSnap — Hardening Migration (Supabase Security & Performance Advisors)
-- Fixes: 0011, 0028, 0029, 0003 (initplan), and 0001 (unindexed foreign keys)
-- ============================================================================

-- 1. Fix 0011_function_search_path_mutable on public.set_updated_at()
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 2. Fix 0028 & 0029: Prevent direct RPC calls to SECURITY DEFINER trigger function
-- (Trigger AFTER INSERT ON auth.users tetap berjalan normal.)
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 3. Fix 0003_auth_rls_initplan: Cache auth.uid() per statement via (select auth.uid())
DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own"
  ON public.users
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own"
  ON public.users
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "session_participants_select_own" ON public.session_participants;
CREATE POLICY "session_participants_select_own"
  ON public.session_participants
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 4. Fix 0001_unindexed_foreign_keys on public.rooms
CREATE INDEX IF NOT EXISTS idx_rooms_host_user_id
  ON public.rooms(host_user_id)
  WHERE host_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rooms_guest_user_id
  ON public.rooms(guest_user_id)
  WHERE guest_user_id IS NOT NULL;
