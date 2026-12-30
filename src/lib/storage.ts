import type { SessionMediaUrls, SessionSignedUploads } from "@/lib/api/types";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export const DEFAULT_STORAGE_BUCKET = "duosnap-media";
export const MAX_STRIP_BYTES = 8 * 1024 * 1024;
export const MAX_GIF_BYTES = 6 * 1024 * 1024;
export const SIGNED_UPLOAD_EXPIRES_IN_SEC = 120;

export const SESSION_MEDIA_FILES = {
  strip: "strip.png",
  highlightGif: "highlight.gif",
  liveStripGif: "live-strip.gif",
} as const;

const SESSION_FILE_RULES: Readonly<
  Record<string, { maxBytes: number; expectedMime: string }>
> = {
  [SESSION_MEDIA_FILES.strip]: {
    maxBytes: MAX_STRIP_BYTES,
    expectedMime: "image/png",
  },
  [SESSION_MEDIA_FILES.highlightGif]: {
    maxBytes: MAX_GIF_BYTES,
    expectedMime: "image/gif",
  },
  [SESSION_MEDIA_FILES.liveStripGif]: {
    maxBytes: MAX_GIF_BYTES,
    expectedMime: "image/gif",
  },
};

const DELETE_CHUNK_SIZE = 100;

export function getStorageBucket(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_STORAGE_BUCKET;
}

export function buildSessionMediaKeys(sessionId: string): SessionMediaUrls {
  const prefix = `sessions/${sessionId}`;
  return {
    strip: `${prefix}/${SESSION_MEDIA_FILES.strip}`,
    highlightGif: `${prefix}/${SESSION_MEDIA_FILES.highlightGif}`,
    liveStripGif: `${prefix}/${SESSION_MEDIA_FILES.liveStripGif}`,
  };
}

export function getPublicMediaUrl(
  key: string,
  options?: { supabaseUrl?: string; bucket?: string },
): string {
  const rawBaseUrl = options?.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!rawBaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL belum diatur.");
  }

  const baseUrl = rawBaseUrl.replace(/\/+$/, "");
  const bucket = options?.bucket ?? getStorageBucket();
  const cleanKey = key.replace(/^\/+/, "");

  return `${baseUrl}/storage/v1/object/public/${bucket}/${cleanKey}`;
}

export function getSessionPublicUrls(
  sessionId: string,
  options?: { supabaseUrl?: string; bucket?: string },
): SessionMediaUrls {
  const keys = buildSessionMediaKeys(sessionId);
  return {
    strip: getPublicMediaUrl(keys.strip, options),
    highlightGif: getPublicMediaUrl(keys.highlightGif, options),
    liveStripGif: getPublicMediaUrl(keys.liveStripGif, options),
  };
}

export async function createSessionUploadUrls(sessionId: string): Promise<{
  bucket: string;
  uploads: SessionSignedUploads;
  uploadExpiresInSec: number;
}> {
  const bucket = getStorageBucket();
  const keys = buildSessionMediaKeys(sessionId);
  const storage = getSupabaseAdminClient().storage.from(bucket);

  const [stripRes, highlightRes, liveStripRes] = await Promise.all([
    storage.createSignedUploadUrl(keys.strip, { upsert: true }),
    storage.createSignedUploadUrl(keys.highlightGif, { upsert: true }),
    storage.createSignedUploadUrl(keys.liveStripGif, { upsert: true }),
  ]);

  if (stripRes.error || !stripRes.data) {
    throw new Error(
      `Gagal membuat Signed Upload URL untuk strip.png: ${stripRes.error?.message ?? "unknown error"}`,
    );
  }
  if (highlightRes.error || !highlightRes.data) {
    throw new Error(
      `Gagal membuat Signed Upload URL untuk highlight.gif: ${highlightRes.error?.message ?? "unknown error"}`,
    );
  }
  if (liveStripRes.error || !liveStripRes.data) {
    throw new Error(
      `Gagal membuat Signed Upload URL untuk live-strip.gif: ${liveStripRes.error?.message ?? "unknown error"}`,
    );
  }

  return {
    bucket,
    uploads: {
      strip: {
        path: stripRes.data.path,
        token: stripRes.data.token,
        signedUrl: stripRes.data.signedUrl,
      },
      highlightGif: {
        path: highlightRes.data.path,
        token: highlightRes.data.token,
        signedUrl: highlightRes.data.signedUrl,
      },
      liveStripGif: {
        path: liveStripRes.data.path,
        token: liveStripRes.data.token,
        signedUrl: liveStripRes.data.signedUrl,
      },
    },
    uploadExpiresInSec: SIGNED_UPLOAD_EXPIRES_IN_SEC,
  };
}

export async function verifySessionFilesExist(sessionId: string): Promise<{
  ok: boolean;
  missing: string[];
  oversized: string[];
  invalidType: string[];
}> {
  const bucket = getStorageBucket();
  const folder = `sessions/${sessionId}`;
  const { data, error } = await getSupabaseAdminClient()
    .storage.from(bucket)
    .list(folder, { limit: 10 });

  if (error) {
    throw new Error(`Gagal memverifikasi file sesi di storage: ${error.message}`);
  }

  const filesByName = new Map((data ?? []).map((item) => [item.name, item]));
  const missing: string[] = [];
  const oversized: string[] = [];
  const invalidType: string[] = [];

  for (const [fileName, rule] of Object.entries(SESSION_FILE_RULES)) {
    const file = filesByName.get(fileName);
    if (!file) {
      missing.push(fileName);
      continue;
    }

    const metadata =
      file.metadata && typeof file.metadata === "object"
        ? (file.metadata as { size?: unknown; mimetype?: unknown })
        : undefined;

    const parsedSize =
      typeof metadata?.size === "number"
        ? metadata.size
        : typeof metadata?.size === "string" && metadata.size.trim().length > 0
          ? Number(metadata.size)
          : Number.NaN;

    if (!Number.isFinite(parsedSize) || parsedSize <= 0) {
      missing.push(fileName);
    } else if (parsedSize > rule.maxBytes) {
      oversized.push(fileName);
    }

    const mime =
      typeof metadata?.mimetype === "string"
        ? metadata.mimetype.trim().toLowerCase()
        : "";
    if (!mime || mime !== rule.expectedMime) {
      invalidType.push(fileName);
    }
  }

  return {
    ok:
      missing.length === 0 &&
      oversized.length === 0 &&
      invalidType.length === 0,
    missing,
    oversized,
    invalidType,
  };
}

export async function deleteStorageObjects(keys: string[]): Promise<number> {
  const uniqueKeys = Array.from(
    new Set(keys.map((key) => key.trim().replace(/^\/+/, "")).filter(Boolean)),
  );

  if (uniqueKeys.length === 0) {
    return 0;
  }

  const bucket = getStorageBucket();
  const storage = getSupabaseAdminClient().storage.from(bucket);
  let removedCount = 0;

  for (let i = 0; i < uniqueKeys.length; i += DELETE_CHUNK_SIZE) {
    const chunk = uniqueKeys.slice(i, i + DELETE_CHUNK_SIZE);
    const { data, error } = await storage.remove(chunk);

    if (error) {
      throw new Error(`Gagal menghapus file dari Supabase Storage: ${error.message}`);
    }

    removedCount += Array.isArray(data) ? data.length : chunk.length;
  }

  return removedCount;
}
