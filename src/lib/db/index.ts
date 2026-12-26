import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type DuoSnapDb = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as {
  __duosnapSqlClient?: ReturnType<typeof postgres>;
  __duosnapDb?: DuoSnapDb;
};

/**
 * Mengembalikan singleton Drizzle client berbasis Supabase Transaction Pooler (port 6543).
 * Diinisialisasi secara lazy agar `next build` di CI/preview tidak gagal saat DATABASE_URL belum tersedia.
 */
export function getDb(): DuoSnapDb {
  if (globalForDb.__duosnapDb) {
    return globalForDb.__duosnapDb;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL belum diatur. Isi connection string Supabase Transaction Pooler (port 6543) di .env.local.",
    );
  }

  // Wajib { prepare: false } untuk Supabase Transaction Pooler (PgBouncer port 6543) di Vercel Serverless
  const client =
    globalForDb.__duosnapSqlClient ??
    postgres(connectionString, { prepare: false });
  const instance = drizzle(client, { schema });

  globalForDb.__duosnapSqlClient = client;
  globalForDb.__duosnapDb = instance;

  return instance;
}

export const db: DuoSnapDb = new Proxy({} as DuoSnapDb, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
