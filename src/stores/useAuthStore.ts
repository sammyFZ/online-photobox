import { create } from "zustand";
import { apiFetch } from "@/lib/api/client";
import type { MeResponseData, UserProfile } from "@/lib/api/types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export interface MinimalSupabaseUser {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

export interface AuthState {
  user: UserProfile | null;
  /** True setelah pengecekan sesi perdana (`getSession`) selesai */
  hydrated: boolean;
  setUser: (user: UserProfile | null) => void;
  clearUser: () => void;
  /**
   * Idempotent: hanya inisialisasi sekali per tab browser agar navigasi antar halaman
   * menampilkan `@username` secara instan (0ms, nol kedipan `Masuk` -> `@username`).
   */
  initAuth: () => void;
}

/**
 * Memetakan objek user dari Supabase Auth ke tipe `UserProfile` DuoSnap.
 */
export function mapSupabaseUserToProfile(
  authUser: MinimalSupabaseUser,
): UserProfile {
  const metadata = authUser.user_metadata ?? {};
  const displayName =
    typeof metadata.display_name === "string" && metadata.display_name.trim()
      ? metadata.display_name.trim()
      : typeof metadata.full_name === "string" && metadata.full_name.trim()
        ? metadata.full_name.trim()
        : null;
  const avatarUrl =
    typeof metadata.avatar_url === "string" && metadata.avatar_url.trim()
      ? metadata.avatar_url.trim()
      : null;

  return {
    id: authUser.id,
    email: authUser.email ?? "",
    displayName,
    avatarUrl,
  };
}

let authInitialized = false;
let meSyncedUserId: string | null = null;

async function syncProfileFromApi(
  userId: string,
  set: (partial: Partial<AuthState>) => void,
  force = false,
): Promise<void> {
  if (!force && meSyncedUserId === userId) return;
  meSyncedUserId = userId;
  try {
    const data = await apiFetch<MeResponseData>("/api/me");
    if (data.authenticated && data.user) {
      set({ user: data.user, hydrated: true });
    } else {
      set({ user: null, hydrated: true });
      meSyncedUserId = null;
    }
  } catch {
    // Biarkan profil lokal dari getSession() tetap tampil jika request background gagal
    if (meSyncedUserId === userId) {
      meSyncedUserId = null;
    }
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  hydrated: false,

  setUser: (user) => set({ user, hydrated: true }),
  clearUser: () => {
    meSyncedUserId = null;
    set({ user: null, hydrated: true });
  },

  initAuth: () => {
    if (typeof window === "undefined") return;
    if (authInitialized) return;
    authInitialized = true;

    let supabase: ReturnType<typeof createSupabaseBrowserClient>;
    try {
      supabase = createSupabaseBrowserClient();
    } catch {
      set({ user: null, hydrated: true });
      return;
    }

    // 1. Baca sesi lokal instan (< 5ms) untuk menghindari delay roundtrip server
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        const sessionUser = data.session?.user;
        if (sessionUser) {
          set({
            user: mapSupabaseUserToProfile(sessionUser),
            hydrated: true,
          });
          // 2. Sinkronkan profil DB dari GET /api/me sekali di background
          void syncProfileFromApi(sessionUser.id, set);
        } else {
          set({ user: null, hydrated: true });
        }
      })
      .catch(() => {
        set({ user: null, hydrated: true });
      });

    // 3. Dengarkan perubahan auth real-time (login / logout / token refresh)
    supabase.auth.onAuthStateChange((event, session) => {
      const sessionUser = session?.user;
      if (sessionUser) {
        set({
          user: mapSupabaseUserToProfile(sessionUser),
          hydrated: true,
        });
        void syncProfileFromApi(sessionUser.id, set, event === "USER_UPDATED");
      } else {
        meSyncedUserId = null;
        set({ user: null, hydrated: true });
      }
    });
  },
}));
