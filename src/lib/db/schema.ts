import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { BackgroundCategory } from "@/lib/canvas/backgrounds";
import type { FrameStyleId } from "@/lib/canvas/frame-styles";
import type { GridCols, GridRows } from "@/lib/canvas/grid-layout";

export interface RoomConfig {
  gridCols: GridCols;
  gridRows: GridRows;
  frameStyle: FrameStyleId;
  bgType: BackgroundCategory | "custom";
  bgValue: string;
  filter: "normal" | "bw" | "warm-vintage" | "soft-pastel";
  swapPositions: boolean;
  countdownSec: number;
  sessionLimitSec: number;
}

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  gridCols: 2,
  gridRows: 2,
  frameStyle: "classic-pink",
  bgType: "motif",
  bgValue: "sakura-dots",
  filter: "normal",
  swapPositions: false,
  countdownSec: 5,
  sessionLimitSec: 300,
};

// 1. Profil Pengguna (sinkron dengan Supabase auth.users via trigger handle_new_user)
export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull().unique(),
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// 2. Room Kolaborasi Duo (TTL 4 jam)
export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: varchar("code", { length: 12 }).notNull().unique(),
    mode: varchar("mode", { length: 10 }).notNull().default("duo"),
    hostUserId: uuid("host_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    hostGuestToken: varchar("host_guest_token", { length: 64 }).notNull(),
    guestUserId: uuid("guest_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    guestGuestToken: varchar("guest_guest_token", { length: 64 }),
    status: varchar("status", { length: 24 }).notNull().default("waiting"),
    config: jsonb("config")
      .$type<RoomConfig>()
      .notNull()
      .default(DEFAULT_ROOM_CONFIG),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true })
      .notNull()
      .default(sql`NOW() + INTERVAL '4 hours'`),
  },
  (table) => [
    index("idx_rooms_code").on(table.code),
    index("idx_rooms_expires_at").on(table.expiresAt),
    index("idx_rooms_status").on(table.status),
    index("idx_rooms_host_user_id")
      .on(table.hostUserId)
      .where(sql`${table.hostUserId} IS NOT NULL`),
    index("idx_rooms_guest_user_id")
      .on(table.guestUserId)
      .where(sql`${table.guestUserId} IS NOT NULL`),
    check("chk_rooms_code_format", sql`${table.code} ~ '^SNAP-[A-Z2-9]{4}$'`),
    check("chk_rooms_mode", sql`${table.mode} IN ('solo', 'duo')`),
    check(
      "chk_rooms_status",
      sql`${table.status} IN ('waiting', 'active', 'capturing', 'selecting_background', 'processing', 'completed', 'closed', 'expired')`,
    ),
  ],
);

// 3. Sesi Hasil Foto & Dual-GIF (Retensi 7 Hari)
export const photoSessions = pgTable(
  "photo_sessions",
  {
    id: varchar("id", { length: 16 }).primaryKey(),
    roomId: uuid("room_id").references(() => rooms.id, {
      onDelete: "set null",
    }),
    mode: varchar("mode", { length: 10 }).notNull(),

    gridCols: integer("grid_cols").notNull(),
    gridRows: integer("grid_rows").notNull(),
    poseCount: integer("pose_count").notNull(),

    frameStyle: varchar("frame_style", { length: 30 })
      .notNull()
      .default("classic-pink"),
    backgroundId: varchar("background_id", { length: 40 })
      .notNull()
      .default("sakura-dots"),

    photoStripKey: text("photo_strip_key").notNull(),
    highlightGifKey: text("highlight_gif_key").notNull(),
    liveStripGifKey: text("live_strip_gif_key").notNull(),

    highlightGifDurationMs: integer("highlight_gif_duration_ms").notNull(),
    liveStripGifDurationMs: integer("live_strip_gif_duration_ms").notNull(),

    status: varchar("status", { length: 20 }).notNull().default("uploading"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true })
      .notNull()
      .default(sql`NOW() + INTERVAL '7 days'`),
  },
  (table) => [
    index("idx_photo_sessions_expires_at").on(table.expiresAt),
    index("idx_photo_sessions_status_created").on(table.status, table.createdAt),
    index("idx_photo_sessions_room_created")
      .on(table.roomId, table.createdAt)
      .where(sql`${table.roomId} IS NOT NULL`),
    check("chk_sessions_mode", sql`${table.mode} IN ('solo', 'duo')`),
    check("chk_sessions_grid_cols", sql`${table.gridCols} BETWEEN 1 AND 2`),
    check("chk_sessions_grid_rows", sql`${table.gridRows} BETWEEN 1 AND 3`),
    check(
      "chk_sessions_pose_count",
      sql`${table.poseCount} BETWEEN 1 AND 6 AND ${table.poseCount} = ${table.gridCols} * ${table.gridRows}`,
    ),
    check(
      "chk_sessions_highlight_gif_duration",
      sql`${table.highlightGifDurationMs} > 0 AND ${table.highlightGifDurationMs} <= 5000`,
    ),
    check(
      "chk_sessions_live_strip_gif_duration",
      sql`${table.liveStripGifDurationMs} > 0 AND ${table.liveStripGifDurationMs} <= 5000`,
    ),
    check(
      "chk_sessions_status",
      sql`${table.status} IN ('uploading', 'ready', 'deleted')`,
    ),
  ],
);

// 4. Relasi Peserta ke Sesi (Host & Guest)
export const sessionParticipants = pgTable(
  "session_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: varchar("session_id", { length: 16 })
      .notNull()
      .references(() => photoSessions.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    guestToken: varchar("guest_token", { length: 64 }),
    role: varchar("role", { length: 10 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("uq_participants_session_user").on(table.sessionId, table.userId),
    unique("uq_participants_session_guest").on(
      table.sessionId,
      table.guestToken,
    ),
    index("idx_session_participants_user_id")
      .on(table.userId)
      .where(sql`${table.userId} IS NOT NULL`),
    index("idx_session_participants_guest_token")
      .on(table.guestToken)
      .where(sql`${table.guestToken} IS NOT NULL`),
    check(
      "chk_participants_identity",
      sql`${table.userId} IS NOT NULL OR ${table.guestToken} IS NOT NULL`,
    ),
    check("chk_participants_role", sql`${table.role} IN ('host', 'guest')`),
  ],
);

// 5. Rate Limiting Atomik via PostgreSQL (tanpa Redis)
export const apiRateLimits = pgTable(
  "api_rate_limits",
  {
    rateKey: varchar("rate_key", { length: 128 }).primaryKey(),
    windowStart: timestamp("window_start", { withTimezone: true })
      .notNull()
      .defaultNow(),
    requestCount: integer("request_count").notNull().default(1),
  },
  (table) => [
    index("idx_api_rate_limits_window").on(table.windowStart),
    check("chk_rate_limits_count", sql`${table.requestCount} >= 1`),
  ],
);
