import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const globalForSupabaseAdmin = globalThis as unknown as {
  __duosnapSupabaseAdmin?: SupabaseClient;
};

/**
 * Mengembalikan singleton Supabase Admin client berbasis SUPABASE_SERVICE_ROLE_KEY.
 * Wajib hanya dipanggil di server (API Route Handlers, Server Actions, cron).
 */
export function getSupabaseAdminClient(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdminClient() hanya boleh dipanggil di server.");
  }

  if (globalForSupabaseAdmin.__duosnapSupabaseAdmin) {
    return globalForSupabaseAdmin.__duosnapSupabaseAdmin;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diatur di environment server.",
    );
  }

  const client = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  if (process.env.NODE_ENV !== "production") {
    globalForSupabaseAdmin.__duosnapSupabaseAdmin = client;
  }

  return client;
}
