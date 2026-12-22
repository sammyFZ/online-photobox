import { z } from "zod";
import { FRAME_STYLE_IDS } from "@/lib/canvas/frame-styles";
import {
  MAX_GRID_COLS,
  MAX_GRID_ROWS,
  MIN_GRID_COLS,
  MIN_GRID_ROWS,
} from "@/lib/canvas/grid-layout";

export const ROOM_CODE_REGEX = /^SNAP-[A-Z2-9]{4}$/;

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(ROOM_CODE_REGEX, "Format kode room harus SNAP-XXXX (tanpa 0/O/1/I).");

export const guestTokenSchema = z
  .string()
  .trim()
  .min(8, "guestToken terlalu pendek.")
  .max(64, "guestToken terlalu panjang.");

export const gridColsSchema = z
  .number()
  .int()
  .min(MIN_GRID_COLS)
  .max(MAX_GRID_COLS);

export const gridRowsSchema = z
  .number()
  .int()
  .min(MIN_GRID_ROWS)
  .max(MAX_GRID_ROWS);

export const frameStyleSchema = z.enum(FRAME_STYLE_IDS);

export const createRoomSchema = z.object({
  guestToken: guestTokenSchema,
  gridCols: gridColsSchema.default(2),
  gridRows: gridRowsSchema.default(2),
  frameStyle: frameStyleSchema.default("classic-pink"),
});

export const joinRoomSchema = z.object({
  guestToken: guestTokenSchema,
});

export const livekitTokenSchema = z.object({
  roomId: z.string().uuid(),
  guestToken: guestTokenSchema,
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
export type LivekitTokenInput = z.infer<typeof livekitTokenSchema>;
