import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL belum diatur. Isi connection string Supabase Transaction Pooler (port 6543) di .env.local.",
  );
}

// Wajib { prepare: false } untuk Supabase Transaction Pooler (PgBouncer port 6543) di Vercel Serverless
const globalForDb = globalThis as unknown as {
  __duosnapSqlClient?: ReturnType<typeof postgres>;
};

const client =
  globalForDb.__duosnapSqlClient ?? postgres(connectionString, { prepare: false });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__duosnapSqlClient = client;
}

export const db = drizzle(client, { schema });
