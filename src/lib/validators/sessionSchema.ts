import { z } from "zod";
import { isValidBackgroundId } from "@/lib/canvas/backgrounds";
import { MAX_GIF_DURATION_MS } from "@/lib/canvas/gif-duration";
import {
  frameStyleSchema,
  gridColsSchema,
  gridRowsSchema,
  guestTokenSchema,
} from "./roomSchema";

export const backgroundIdSchema = z
  .string()
  .trim()
  .refine(isValidBackgroundId, {
    message:
      "backgroundId harus salah satu dari 10 preset baku atau warna hex #RRGGBB.",
  });

export const colorFilterSchema = z.enum([
  "normal",
  "bw",
  "warm-vintage",
  "soft-pastel",
]);

export const sessionModeSchema = z.enum(["solo", "duo"]);

export const gifDurationMsSchema = z
  .number()
  .int()
  .positive("Durasi GIF harus lebih dari 0 ms.")
  .max(
    MAX_GIF_DURATION_MS,
    `Durasi GIF tidak boleh melebihi ${MAX_GIF_DURATION_MS} ms.`,
  );

export const initSessionSchema = z
  .object({
    roomId: z.string().uuid().optional(),
    mode: sessionModeSchema,
    gridCols: gridColsSchema,
    gridRows: gridRowsSchema,
    frameStyle: frameStyleSchema,
    backgroundId: backgroundIdSchema,
    poseCount: z.number().int().min(1).max(6),
    highlightGifDurationMs: gifDurationMsSchema,
    liveStripGifDurationMs: gifDurationMsSchema,
    guestToken: guestTokenSchema,
  })
  .refine((data) => data.poseCount === data.gridCols * data.gridRows, {
    message: "poseCount harus sama dengan gridCols * gridRows.",
    path: ["poseCount"],
  });

export const completeSessionSchema = z.object({
  guestToken: guestTokenSchema,
});

export const claimSessionSchema = z.object({
  guestToken: guestTokenSchema,
});

export type InitSessionInput = z.infer<typeof initSessionSchema>;
export type CompleteSessionInput = z.infer<typeof completeSessionSchema>;
export type ClaimSessionInput = z.infer<typeof claimSessionSchema>;
