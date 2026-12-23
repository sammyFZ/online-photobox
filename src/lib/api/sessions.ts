import { nanoid } from "nanoid";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function generateSessionId(): string {
  return nanoid(14);
}

export function isSessionExpired(
  expiresAt: Date,
  now: Date = new Date(),
): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function computeRemainingDays(
  expiresAt: Date,
  now: Date = new Date(),
): number {
  const diffMs = expiresAt.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / MS_PER_DAY);
}
