"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import type { RealtimeEventMap, RealtimeEventName } from "@/lib/api/types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { BoothRole } from "@/stores/useBoothStore";

/**
 * Daftar lengkap 10 event baku Supabase Realtime Broadcast untuk Mode Duo
 * sesuai `api_contract.md` v1.1 dan `src/lib/api/types.ts`.
 */
export const ALL_REALTIME_EVENTS: readonly RealtimeEventName[] = [
  "ROOM_CONFIG_UPDATED",
  "PARTICIPANT_TRANSFORM",
  "SESSION_TIMER_SYNC",
  "COUNTDOWN_START",
  "POSE_CAPTURED",
  "STEP_CHANGED",
  "BACKGROUND_UPDATED",
  "PROCESSING_PROGRESS",
  "SESSION_COMPLETED",
  "SESSION_ABORTED",
] as const;

export type RoomChannelStatus =
  | "CONNECTING"
  | "SUBSCRIBED"
  | "CHANNEL_ERROR"
  | "TIMED_OUT"
  | "CLOSED";

export interface DuoRoomChannelOptions {
  roomId: string;
  role: BoothRole;
  participantKey: string;
  onEvent: <E extends RealtimeEventName>(
    event: E,
    payload: RealtimeEventMap[E],
  ) => void;
  onPresenceRolesChange?: (roles: BoothRole[]) => void;
  onStatusChange?: (status: RoomChannelStatus) => void;
}

export interface DuoRoomChannelHandle {
  subscribe: () => void;
  broadcast: <E extends RealtimeEventName>(
    event: E,
    payload: RealtimeEventMap[E],
  ) => Promise<void>;
  unsubscribe: () => Promise<void>;
}

/**
 * Membentuk nama topik channel baku (`photobox:room:${roomId}`) sesuai `api_contract.md` v1.1
 * agar memakai UUID 122-bit (tidak mudah ditebak) dan sinkron dengan LiveKit `room-${roomId}`.
 */
export function buildRoomChannelName(roomId: string): string {
  return `photobox:room:${roomId.trim()}`;
}

/**
 * Wrapper typed untuk Supabase Realtime Broadcast + Presence pada Mode Duo (`/room/[code]`).
 * - Menggunakan `broadcast: { self: false }` agar pengirim tidak menerima echo event sendiri.
 * - Melacak presence `host` & `guest` untuk mendeteksi teman masuk/keluar secara real-time.
 */
export function createDuoRoomChannel(
  options: DuoRoomChannelOptions,
): DuoRoomChannelHandle {
  const channelName = buildRoomChannelName(options.roomId);
  let supabaseClient: ReturnType<typeof createSupabaseBrowserClient> | null = null;
  let channel: RealtimeChannel | null = null;
  let subscribed = false;
  let disposed = false;

  function extractPresenceRoles(activeChannel: RealtimeChannel): BoothRole[] {
    const state = activeChannel.presenceState<{ role?: BoothRole }>();
    const roles = new Set<BoothRole>();
    for (const entries of Object.values(state)) {
      for (const entry of entries) {
        if (entry.role === "host" || entry.role === "guest") {
          roles.add(entry.role);
        }
      }
    }
    return Array.from(roles);
  }

  function subscribe(): void {
    if (channel) return;
    disposed = false;
    options.onStatusChange?.("CONNECTING");

    const supabase = createSupabaseBrowserClient();
    supabaseClient = supabase;
    const nextChannel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false },
        presence: { key: `${options.role}:${options.participantKey.slice(0, 10)}` },
      },
    });

    for (const eventName of ALL_REALTIME_EVENTS) {
      nextChannel.on("broadcast", { event: eventName }, (message) => {
        if (disposed || channel !== nextChannel) return;
        const payload = message.payload as RealtimeEventMap[typeof eventName] | undefined;
        if (payload !== undefined) {
          options.onEvent(eventName, payload);
        }
      });
    }

    nextChannel.on("presence", { event: "sync" }, () => {
      if (disposed || channel !== nextChannel) return;
      options.onPresenceRolesChange?.(extractPresenceRoles(nextChannel));
    });

    nextChannel.on("presence", { event: "join" }, () => {
      if (disposed || channel !== nextChannel) return;
      options.onPresenceRolesChange?.(extractPresenceRoles(nextChannel));
    });

    nextChannel.on("presence", { event: "leave" }, () => {
      if (disposed || channel !== nextChannel) return;
      options.onPresenceRolesChange?.(extractPresenceRoles(nextChannel));
    });

    nextChannel.subscribe(async (status) => {
      if (disposed || channel !== nextChannel) return;
      if (status === "SUBSCRIBED") {
        subscribed = true;
        options.onStatusChange?.("SUBSCRIBED");
        try {
          await nextChannel.track({
            role: options.role,
            joinedAt: Date.now(),
          });
        } catch {
          // Abaikan bila presence track gagal sementara
        }
      } else if (status === "CHANNEL_ERROR") {
        subscribed = false;
        options.onStatusChange?.("CHANNEL_ERROR");
      } else if (status === "TIMED_OUT") {
        subscribed = false;
        options.onStatusChange?.("TIMED_OUT");
      } else if (status === "CLOSED") {
        subscribed = false;
        options.onStatusChange?.("CLOSED");
      }
    });

    channel = nextChannel;
  }

  async function broadcast<E extends RealtimeEventName>(
    event: E,
    payload: RealtimeEventMap[E],
  ): Promise<void> {
    if (!channel || !subscribed || disposed) return;
    try {
      await channel.send({
        type: "broadcast",
        event,
        payload,
      });
    } catch (err) {
      console.warn(`[DuoSnap Realtime] Gagal kirim ${event}:`, err);
    }
  }

  async function unsubscribe(): Promise<void> {
    disposed = true;
    if (!channel) return;
    const target = channel;
    const client = supabaseClient;
    channel = null;
    supabaseClient = null;
    subscribed = false;
    try {
      await target.untrack();
    } catch {
      // Abaikan jika channel sudah tutup
    }
    try {
      if (client) {
        await client.removeChannel(target);
      } else {
        await target.unsubscribe();
      }
    } catch {
      // Abaikan error saat cleanup
    }
  }

  return {
    subscribe,
    broadcast,
    unsubscribe,
  };
}
