import type { BackgroundCategory } from "@/lib/canvas/backgrounds";
import type { FrameStyleId } from "@/lib/canvas/frame-styles";
import type { GridCols, GridRows } from "@/lib/canvas/grid-layout";
import type { RoomConfig } from "@/lib/db/schema";
import type {
  BoothFilter,
  BoothMode,
  BoothRole,
  BoothStep,
} from "@/stores/useBoothStore";

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "ROOM_FULL"
  | "ROOM_CLOSED"
  | "SESSION_EXPIRED"
  | "MEDIA_UPLOAD_INCOMPLETE"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export interface ApiErrorDetail {
  path: (string | number)[];
  message: string;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiError {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export type RoomStatus =
  | "waiting"
  | "active"
  | "capturing"
  | "selecting_background"
  | "processing"
  | "completed"
  | "closed"
  | "expired";

export type PhotoSessionStatus = "uploading" | "ready" | "deleted";

// === A. Auth & Profil ===

export interface UserProfile {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface MeResponseData {
  authenticated: boolean;
  user: UserProfile | null;
  guestToken: string | null;
}

// === B. Rooms (Mode Duo) ===

export interface CreateRoomResponseData {
  roomId: string;
  code: string;
  mode: BoothMode;
  status: RoomStatus;
  config: RoomConfig;
  joinUrl: string;
  shortUrl: string;
  expiresAt: string;
}

export interface RoomInfoResponseData {
  id: string;
  code: string;
  mode: BoothMode;
  status: RoomStatus;
  config: RoomConfig;
  participantCount: number;
  isFull: boolean;
  role: BoothRole | null;
  expiresAt: string;
}

export interface JoinRoomResponseData {
  roomId: string;
  code: string;
  role: BoothRole;
  status: RoomStatus;
  config: RoomConfig;
  expiresAt: string;
}

export interface UpdateRoomRequest {
  guestToken: string;
  status?: RoomStatus;
  config?: Partial<RoomConfig>;
}

export interface UpdateRoomResponseData {
  id: string;
  code: string;
  status: RoomStatus;
  config: RoomConfig;
  updatedAt: string;
}

// === C. LiveKit WebRTC Token ===

export interface LivekitTokenResponseData {
  token: string;
  livekitUrl: string;
  roomName: string;
  identity: string;
  role: BoothRole;
}

// === D. Photo Sessions & Supabase Storage Pipeline ===

export interface SignedUploadTarget {
  path: string;
  token: string;
  signedUrl: string;
}

export interface SessionSignedUploads {
  strip: SignedUploadTarget;
  highlightGif: SignedUploadTarget;
  liveStripGif: SignedUploadTarget;
}

export interface SessionMediaUrls {
  strip: string;
  highlightGif: string;
  liveStripGif: string;
}

export interface InitSessionResponseData {
  sessionId: string;
  bucket: string;
  uploads: SessionSignedUploads;
  uploadExpiresInSec: number;
  expiresAt: string;
}

export interface CompleteSessionResponseData {
  sessionId: string;
  shareUrl: string;
  shortUrl: string | null;
  expiresAt: string;
}

export interface SessionDetailResponseData {
  id: string;
  mode: BoothMode;
  roomCode: string | null;
  gridCols: GridCols;
  gridRows: GridRows;
  poseCount: number;
  frameStyle: FrameStyleId;
  backgroundId: string;
  urls: SessionMediaUrls;
  shareUrl: string;
  shortUrl: string | null;
  highlightGifDurationMs: number;
  liveStripGifDurationMs: number;
  createdAt: string;
  expiresAt: string;
  remainingDays: number;
  isOwner: boolean;
  canClaim: boolean;
}

export interface ClaimSessionResponseData {
  claimed: boolean;
  sessionId: string;
}

export interface DeleteSessionResponseData {
  deleted: boolean;
  sessionId: string;
}

// === F. Riwayat 7 Hari ===

export interface HistorySessionItem {
  id: string;
  roomCode: string | null;
  mode: BoothMode;
  role: BoothRole;
  gridCols: GridCols;
  gridRows: GridRows;
  poseCount: number;
  frameStyle: FrameStyleId;
  backgroundId: string;
  thumbnailUrl: string;
  shareUrl: string;
  shortUrl: string | null;
  createdAt: string;
  expiresAt: string;
  remainingDays: number;
}

export interface HistoryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface HistoryResponseData {
  user: UserProfile;
  sessions: HistorySessionItem[];
  pagination: HistoryPagination;
}

// === G. Scheduled Cleanup ===

export interface CronCleanupResponseData {
  deletedStorageFiles: number;
  deletedSessions: number;
  deletedStaleUploads: number;
  deletedRooms: number;
  deletedRateLimits: number;
  executedAt: string;
}

// === 4. Supabase Realtime Broadcast Events ===

export interface RealtimeEventMap {
  ROOM_CONFIG_UPDATED: {
    gridCols: GridCols;
    gridRows: GridRows;
    frameStyle: FrameStyleId;
    swapPositions: boolean;
  };
  PARTICIPANT_TRANSFORM: {
    role: BoothRole;
    mirror: boolean;
    scale: number;
    offsetX: number;
    offsetY: number;
    bgRemovalEnabled: boolean;
  };
  SESSION_TIMER_SYNC: {
    remainingSec: number;
    expiresAtTs: number;
  };
  COUNTDOWN_START: {
    poseIndex: number;
    totalPoses: number;
    countdownSec: number;
    startAtServerTs: number;
  };
  POSE_CAPTURED: {
    poseIndex: number;
  };
  STEP_CHANGED: {
    step: BoothStep;
  };
  BACKGROUND_UPDATED: {
    bgType: BackgroundCategory | "custom";
    bgValue: string;
    filter: BoothFilter;
  };
  PROCESSING_PROGRESS: {
    stage: "compositing" | "encoding_gif" | "uploading";
    percent: number;
  };
  SESSION_COMPLETED: {
    sessionId: string;
    shareUrl: string;
  };
  SESSION_ABORTED: {
    reason: "peer_disconnected" | "host_cancelled" | "session_timeout";
  };
}

export type RealtimeEventName = keyof RealtimeEventMap;
