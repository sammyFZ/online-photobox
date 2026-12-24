"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * Provider global Motion agar seluruh animasi otomatis menghormati
 * pengaturan `prefers-reduced-motion` sistem pengguna.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
