"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackgroundPicker } from "@/components/studio/BackgroundPicker";
import { CountdownOverlay } from "@/components/studio/CountdownOverlay";
import { SessionTimer } from "@/components/studio/SessionTimer";
import { StripProgressPanel } from "@/components/studio/StripProgressPanel";
import {
  BgRemovalProgressModal,
  CameraPermissionModal,
  ExitConfirmModal,
  RenderProgressModal,
  type CameraPermissionMode,
  type LocalExportResult,
  type RenderStage,
} from "@/components/studio/StudioModals";
import { BoothStepper } from "@/components/ui/BoothStepper";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";
import { PixelButton } from "@/components/ui/PixelButton";
import { PixelWindow } from "@/components/ui/PixelWindow";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import type {
  CompleteSessionResponseData,
  InitSessionResponseData,
  JoinRoomResponseData,
  LivekitTokenResponseData,
  RealtimeEventMap,
  RealtimeEventName,
} from "@/lib/api/types";
import {
  BACKGROUND_PRESETS,
  type BackgroundCategory,
} from "@/lib/canvas/backgrounds";
import {
  BOOTH_FILTERS,
  composeFinalStripPngBlob,
  composeHighlightGifFrames,
  composeLiveStripGifFrames,
} from "@/lib/canvas/compositor";
import {
  cutoutStore,
  type CapturedPoseMemory,
} from "@/lib/canvas/cutout-store";
import {
  captureDuoCompositeBitmap,
  type ParticipantVisualTransform,
} from "@/lib/canvas/duo-frame";
import { getFrameStyleById } from "@/lib/canvas/frame-styles";
import {
  CLIP_FRAME_HEIGHT,
  CLIP_FRAME_WIDTH,
  GIF_FRAME_DELAY_MS,
  getGifSamplingConfig,
} from "@/lib/canvas/gif-duration";
import { GifWorkerClient } from "@/lib/canvas/gif-worker-client";
import { computeGridLayout } from "@/lib/canvas/grid-layout";
import { sessionIdSchema } from "@/lib/validators/sessionSchema";
import {
  DuoLiveKitClient,
  type DuoLiveKitConnectionState,
} from "@/lib/livekit/duo-room";
import {
  abortHdRemovalWorker,
  removeBackgroundHdFromBitmap,
} from "@/lib/mediapipe/hd-remover";
import { processClipCutoutsBatch } from "@/lib/mediapipe/clip-batch";
import { disposeSelfieSegmenter } from "@/lib/mediapipe/segmenter";
import { EASE_OUT, SPRING_SNAPPY } from "@/lib/motion/presets";
import {
  createDuoRoomChannel,
  type DuoRoomChannelHandle,
  type RoomChannelStatus,
} from "@/lib/realtime/room-channel";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getOrCreateGuestToken } from "@/stores/guest-token";
import {
  useBoothStore,
  type BoothFilter,
  type BoothRole,
} from "@/stores/useBoothStore";
import { DuoControlsBar } from "./DuoControlsBar";
import { DuoWaitingOverlay } from "./DuoWaitingOverlay";
import { OfflineBanner, type OfflineBannerKind } from "./OfflineBanner";

const DEFAULT_SESSION_LIMIT_SEC = 300;
const COUNTDOWN_SECONDS = 5;

type RoomAccessErrorKind =
  | "not_found"
  | "expired"
  | "full"
  | "closed"
  | "error";

interface PendingRenderedArtifacts {
  stripBlob: Blob;
  highlightBlob: Blob;
  liveStripBlob: Blob;
  highlightDurationMs: number;
  liveStripDurationMs: number;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function classifyRoomError(
  status: number,
  code?: string,
): RoomAccessErrorKind {
  if (status === 410 || code === "SESSION_EXPIRED") return "expired";
  if (code === "ROOM_FULL") return "full";
  if (code === "ROOM_CLOSED") return "closed";
  if (status === 404 || status === 400 || code === "NOT_FOUND" || code === "VALIDATION_ERROR") {
    return "not_found";
  }
  return "error";
}

function drawDemoParticipant(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeMs: number,
  options: { mirror: boolean; scale: number; variant: "host" | "guest" },
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = options.variant === "host" ? "#FFE4EE" : "#E5FBF0";
  ctx.fillRect(0, 0, width, height);

  const bob = Math.sin(timeMs / 280 + (options.variant === "guest" ? 1.4 : 0)) * 5;
  ctx.save();
  ctx.translate(width / 2, height * 0.58 + bob);
  if (options.mirror) ctx.scale(-1, 1);
  const s = (Math.min(width, height) / 340) * options.scale;
  ctx.scale(s, s);

  // Baju
  ctx.fillStyle = options.variant === "host" ? "#D41E6C" : "#137A4B";
  ctx.strokeStyle = "#2A121F";
  ctx.lineWidth = 6;
  ctx.fillRect(-70, 44, 140, 112);
  ctx.strokeRect(-70, 44, 140, 112);

  // Kerah
  ctx.fillStyle = "#FFE066";
  ctx.fillRect(-28, 44, 56, 18);
  ctx.strokeRect(-28, 44, 56, 18);

  // Kepala
  ctx.fillStyle = "#FFE4C9";
  ctx.fillRect(-56, -74, 112, 102);
  ctx.strokeRect(-56, -74, 112, 102);

  // Rambut
  ctx.fillStyle = "#2A121F";
  ctx.fillRect(-62, -90, 124, 34);
  ctx.fillRect(-62, -56, 16, 40);
  ctx.fillRect(46, -56, 16, 40);

  // Pipi & mata
  ctx.fillStyle = "#FF9EC4";
  ctx.fillRect(-40, -10, 16, 10);
  ctx.fillRect(24, -10, 16, 10);
  ctx.fillStyle = "#2A121F";
  ctx.fillRect(-28, -36, 12, 16);
  ctx.fillRect(16, -36, 12, 16);
  ctx.fillRect(-16, 6, 32, 6);
  ctx.restore();
}

export interface DuoRoomClientProps {
  roomCode: string;
}

/**
 * Orkestrator penuh Mode Duo Realtime (`/room/[code]`, Figma `13:1006` & `13:1505`).
 * - Bergabung lewat `POST /api/rooms/[code]/join`, koneksi LiveKit WebRTC (video only),
 *   dan sinkronisasi 10 event Supabase Realtime Broadcast (`room:${code}`).
 * - Menerapkan pola capture 1 pose per klik + ulangi hanya pose terakhir + Web Worker AI HD (`HAPUS_LATAR_AI.EXE`)
 *   + Host-only direct upload ke Supabase Storage (`duosnap-media`).
 */
export function DuoRoomClient({ roomCode: rawRoomCode }: DuoRoomClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const normalizedCode = rawRoomCode.trim().toUpperCase();

  // State UI serializable dari Zustand
  const step = useBoothStore((state) => state.step);
  const role = useBoothStore((state) => state.role);
  const gridCols = useBoothStore((state) => state.gridCols);
  const gridRows = useBoothStore((state) => state.gridRows);
  const frameStyle = useBoothStore((state) => state.frameStyle);
  const bgType = useBoothStore((state) => state.bgType);
  const bgValue = useBoothStore((state) => state.bgValue);
  const filter = useBoothStore((state) => state.filter);
  const sessionRemainingSec = useBoothStore((state) => state.sessionRemainingSec);
  const captureStatus = useBoothStore((state) => state.captureStatus);
  const currentPoseIndex = useBoothStore((state) => state.currentPoseIndex);
  const transforms = useBoothStore((state) => state.transforms);

  const setStep = useBoothStore((state) => state.setStep);
  const setMode = useBoothStore((state) => state.setMode);
  const setRoom = useBoothStore((state) => state.setRoom);
  const setGrid = useBoothStore((state) => state.setGrid);
  const setFrameStyle = useBoothStore((state) => state.setFrameStyle);
  const setBackground = useBoothStore((state) => state.setBackground);
  const setFilter = useBoothStore((state) => state.setFilter);
  const setSessionRemainingSec = useBoothStore(
    (state) => state.setSessionRemainingSec,
  );
  const setCaptureStatus = useBoothStore((state) => state.setCaptureStatus);
  const setCurrentPoseIndex = useBoothStore(
    (state) => state.setCurrentPoseIndex,
  );
  const updateTransforms = useBoothStore((state) => state.updateTransforms);
  const setProcessingProgress = useBoothStore(
    (state) => state.setProcessingProgress,
  );

  // Room & network state
  const [joiningRoom, setJoiningRoom] = useState(true);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomErrorKind, setRoomErrorKind] = useState<RoomAccessErrorKind | null>(
    null,
  );
  const [roomErrorMessage, setRoomErrorMessage] = useState<string | null>(null);
  const [isBrowserOnline, setIsBrowserOnline] = useState(true);
  const [channelStatus, setChannelStatus] =
    useState<RoomChannelStatus>("CONNECTING");
  const [livekitState, setLivekitState] =
    useState<DuoLiveKitConnectionState>("idle");
  const [dismissedLivekitNotice, setDismissedLivekitNotice] = useState(false);
  const [peerPresenceOnline, setPeerPresenceOnline] = useState(false);
  const [livekitPeerConnected, setLivekitPeerConnected] = useState(false);
  const [remoteVideoReady, setRemoteVideoReady] = useState(false);
  const [peerEverJoined, setPeerEverJoined] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [copiedField, setCopiedField] = useState<"code" | "link" | null>(null);

  // Transformasi peer (disinkronkan via PARTICIPANT_TRANSFORM)
  const [peerTransform, setPeerTransform] = useState<ParticipantVisualTransform>({
    mirror: true,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  });

  // Camera & studio states
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [cameraReady, setCameraReady] = useState(false);
  const [isDemoCamera, setIsDemoCamera] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraModalMode, setCameraModalMode] =
    useState<CameraPermissionMode>("prompt");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceIndex, setActiveDeviceIndex] = useState(0);

  // Capture & HUD states
  const [countdownValue, setCountdownValue] = useState<number | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  const [lastCapturedPoseIndex, setLastCapturedPoseIndex] = useState<
    number | null
  >(null);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<number, string>>(
    {},
  );
  const [guestCapturedCount, setGuestCapturedCount] = useState(0);
  const [posesRevision, setPosesRevision] = useState(0);

  // Batch AI HD removal cut-scene (Langkah 2 -> Langkah 3, Host)
  const [bgModalOpen, setBgModalOpen] = useState(false);
  const [bgActivePoseIdx, setBgActivePoseIdx] = useState(0);
  const [bgCleanedIndices, setBgCleanedIndices] = useState<number[]>([]);
  const [bgProgressPercent, setBgProgressPercent] = useState(0);
  const [bgProgressText, setBgProgressText] = useState(
    "Menyiapkan AI Scanner...",
  );

  // Exit & Render Modals
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [renderModalOpen, setRenderModalOpen] = useState(false);
  const [renderStage, setRenderStage] = useState<RenderStage>("idle");
  const [renderPercent, setRenderPercent] = useState(0);
  const [renderStageLabel, setRenderStageLabel] = useState(
    "Menyiapkan komposisi Duo...",
  );
  const [renderError, setRenderError] = useState<string | null>(null);
  const [localExport, setLocalExport] = useState<LocalExportResult | null>(null);

  // Refs untuk media, LiveKit, Realtime & cleanup
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const demoCanvasRef = useRef<HTMLCanvasElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const livekitRef = useRef<DuoLiveKitClient | null>(null);
  const channelRef = useRef<DuoRoomChannelHandle | null>(null);
  const gifWorkerRef = useRef<GifWorkerClient | null>(null);
  const rafRef = useRef<number | null>(null);
  const captureCancelledRef = useRef(false);
  const bgSkipRef = useRef(false);
  const sessionGenerationRef = useRef(0);
  const transformsRef = useRef(transforms);
  const peerTransformRef = useRef(peerTransform);
  const thumbnailUrlsRef = useRef<Record<number, string>>({});
  const localExportRef = useRef<LocalExportResult | null>(null);
  const pendingArtifactsRef = useRef<PendingRenderedArtifacts | null>(null);
  const roleRef = useRef<BoothRole>(role);
  const roomIdRef = useRef<string | null>(roomId);
  const isMountedRef = useRef(true);
  const joinGenRef = useRef(0);
  const cameraConnectGenRef = useRef(0);
  const guestCountdownGenRef = useRef(0);
  const remoteVideoReadyRef = useRef(false);

  useEffect(() => {
    transformsRef.current = transforms;
  }, [transforms]);

  useEffect(() => {
    peerTransformRef.current = peerTransform;
  }, [peerTransform]);

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    roomIdRef.current = roomId;
  }, [roomId]);

  useEffect(() => {
    remoteVideoReadyRef.current = remoteVideoReady;
  }, [remoteVideoReady]);

  const setPoseThumbnailUrl = useCallback(
    (poseIdx: number, nextUrl: string | null) => {
      const prevMap = thumbnailUrlsRef.current;
      const oldUrl = prevMap[poseIdx];
      if (oldUrl && oldUrl !== nextUrl) {
        URL.revokeObjectURL(oldUrl);
      }
      const nextMap = { ...prevMap };
      if (nextUrl) {
        nextMap[poseIdx] = nextUrl;
      } else {
        delete nextMap[poseIdx];
      }
      thumbnailUrlsRef.current = nextMap;
      setThumbnailUrls(nextMap);
    },
    [],
  );

  const isHost = role === "host";
  const totalPoses = gridCols * gridRows;
  const capturedCount = isHost
    ? Object.keys(thumbnailUrls).length
    : guestCapturedCount;
  const frameMeta = getFrameStyleById(frameStyle);
  const activeStep: 2 | 3 = step === 3 ? 3 : 2;
  const isTakingPhoto =
    captureStatus === "countdown" || captureStatus === "capturing";
  const peerConnected = peerPresenceOnline || livekitPeerConnected;

  useEffect(() => {
    if (peerConnected) {
      setPeerEverJoined(true);
    }
  }, [peerConnected]);

  const inviteUrl = useMemo(() => {
    if (typeof window === "undefined") {
      return `/room/${normalizedCode}`;
    }
    return `${window.location.origin}/room/${normalizedCode}`;
  }, [normalizedCode]);

  const revokeAllThumbnails = useCallback(() => {
    for (const url of Object.values(thumbnailUrlsRef.current)) {
      URL.revokeObjectURL(url);
    }
    thumbnailUrlsRef.current = {};
    setThumbnailUrls({});
  }, []);

  const revokeLocalExport = useCallback(() => {
    const prev = localExportRef.current;
    if (prev) {
      URL.revokeObjectURL(prev.stripUrl);
      URL.revokeObjectURL(prev.highlightGifUrl);
      URL.revokeObjectURL(prev.liveStripGifUrl);
    }
    localExportRef.current = null;
    setLocalExport(null);
  }, []);

  const stopLocalMediaStream = useCallback(() => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const cleanupAllRoomResources = useCallback(() => {
    captureCancelledRef.current = true;
    bgSkipRef.current = true;
    sessionGenerationRef.current += 1;
    joinGenRef.current += 1;
    cameraConnectGenRef.current += 1;
    guestCountdownGenRef.current += 1;
    abortHdRemovalWorker();
    disposeSelfieSegmenter();
    setBgModalOpen(false);
    setLastCapturedPoseIndex(null);

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (livekitRef.current) {
      void livekitRef.current.disconnect();
      livekitRef.current = null;
    }

    if (channelRef.current) {
      void channelRef.current.unsubscribe();
      channelRef.current = null;
    }

    stopLocalMediaStream();
    revokeAllThumbnails();
    revokeLocalExport();
    cutoutStore.clearAll();
    pendingArtifactsRef.current = null;

    if (gifWorkerRef.current) {
      gifWorkerRef.current.terminate();
      gifWorkerRef.current = null;
    }
  }, [revokeAllThumbnails, revokeLocalExport, stopLocalMediaStream]);

  // Helper PATCH /api/rooms/[code] (khusus Host, fire-and-forget aman)
  const patchRoomServer = useCallback(
    async (patch: {
      status?: JoinRoomResponseData["status"];
      config?: Partial<JoinRoomResponseData["config"]>;
    }) => {
      if (roleRef.current !== "host") return;
      try {
        const guestToken = getOrCreateGuestToken();
        await apiFetch(`/api/rooms/${encodeURIComponent(normalizedCode)}`, {
          method: "PATCH",
          body: JSON.stringify({
            guestToken,
            ...patch,
          }),
        });
      } catch (err) {
        console.warn("[DuoSnap] PATCH room gagal:", err);
      }
    },
    [normalizedCode],
  );

  // Deteksi status internet browser (online / offline)
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsBrowserOnline(navigator.onLine);
    const onOnline = () => setIsBrowserOnline(true);
    const onOffline = () => setIsBrowserOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Countdown visual tersinkronisasi untuk Tamu saat menerima COUNTDOWN_START dari Host
  const runGuestCountdownVisual = useCallback(
    async (payload: RealtimeEventMap["COUNTDOWN_START"]) => {
      guestCountdownGenRef.current += 1;
      const myCountdownGen = guestCountdownGenRef.current;
      captureCancelledRef.current = false;
      setCaptureStatus("countdown");
      setCurrentPoseIndex(payload.poseIndex);

      // Batasi kompensasi selisih jam perangkat maks 1.5 dtk agar clock skew antar HP tidak mengacaukan angka
      const clampedElapsedMs = Math.max(
        0,
        Math.min(1500, Date.now() - payload.startAtServerTs),
      );
      const elapsedSec = Math.floor(clampedElapsedMs / 1000);
      const startSec = Math.max(1, payload.countdownSec - elapsedSec);
      const gifConfig = getGifSamplingConfig(payload.totalPoses);

      const clipStartDelayMs = Math.max(
        0,
        startSec * 1000 - gifConfig.recordWindowMs,
      );
      const clipHudTimeoutId = window.setTimeout(() => {
        if (
          captureCancelledRef.current ||
          myCountdownGen !== guestCountdownGenRef.current
        ) {
          return;
        }
        setIsRecordingClip(true);
      }, clipStartDelayMs);

      for (let sec = startSec; sec >= 1; sec -= 1) {
        if (
          captureCancelledRef.current ||
          myCountdownGen !== guestCountdownGenRef.current
        ) {
          break;
        }
        setCountdownValue(sec);
        await waitMs(1000);
      }

      window.clearTimeout(clipHudTimeoutId);
      if (myCountdownGen !== guestCountdownGenRef.current) return;

      setIsRecordingClip(false);
      setCountdownValue(null);

      if (!captureCancelledRef.current) {
        setCaptureStatus("capturing");
        setShutterFlash(true);
        window.setTimeout(() => setShutterFlash(false), 240);
        await waitMs(280);
        if (myCountdownGen === guestCountdownGenRef.current) {
          setCaptureStatus("idle");
        }
      }
    },
    [setCaptureStatus, setCurrentPoseIndex],
  );

  // Penangan 10 event baku Supabase Realtime Broadcast
  const handleRealtimeEvent = useCallback(
    <E extends RealtimeEventName>(event: E, payload: RealtimeEventMap[E]) => {
      switch (event) {
        case "ROOM_CONFIG_UPDATED": {
          if (roleRef.current !== "guest") break;
          const data = payload as RealtimeEventMap["ROOM_CONFIG_UPDATED"];
          setGrid(data.gridCols, data.gridRows);
          setFrameStyle(data.frameStyle);
          updateTransforms({ swapPositions: data.swapPositions });
          break;
        }
        case "PARTICIPANT_TRANSFORM": {
          const data = payload as RealtimeEventMap["PARTICIPANT_TRANSFORM"];
          if (data.role !== roleRef.current) {
            setPeerTransform({
              mirror: data.mirror,
              scale: data.scale,
              offsetX: data.offsetX,
              offsetY: data.offsetY,
            });
          }
          break;
        }
        case "SESSION_TIMER_SYNC": {
          const data = payload as RealtimeEventMap["SESSION_TIMER_SYNC"];
          if (roleRef.current === "guest") {
            setSessionRemainingSec(data.remainingSec);
          }
          break;
        }
        case "COUNTDOWN_START": {
          const data = payload as RealtimeEventMap["COUNTDOWN_START"];
          if (roleRef.current === "guest") {
            void runGuestCountdownVisual(data);
          }
          break;
        }
        case "POSE_CAPTURED": {
          const data = payload as RealtimeEventMap["POSE_CAPTURED"];
          if (roleRef.current === "guest") {
            setGuestCapturedCount((prev) => Math.max(prev, data.poseIndex + 1));
            setCurrentPoseIndex(data.poseIndex + 1);
            setCaptureStatus("idle");
          }
          break;
        }
        case "STEP_CHANGED": {
          const data = payload as RealtimeEventMap["STEP_CHANGED"];
          if (roleRef.current === "guest") {
            setRenderModalOpen(false);
            setRenderStage("idle");
            setRenderError(null);
            if (data.step === 2) {
              setGuestCapturedCount(0);
              setCurrentPoseIndex(0);
              setCaptureStatus("idle");
            }
            setStepDirection(data.step === 3 ? 1 : -1);
            setStep(data.step);
          }
          break;
        }
        case "BACKGROUND_UPDATED": {
          const data = payload as RealtimeEventMap["BACKGROUND_UPDATED"];
          if (roleRef.current === "guest") {
            setBackground(data.bgType, data.bgValue);
            setFilter(data.filter);
          }
          break;
        }
        case "PROCESSING_PROGRESS": {
          const data = payload as RealtimeEventMap["PROCESSING_PROGRESS"];
          if (roleRef.current === "guest") {
            setRenderModalOpen(true);
            setRenderStage(data.stage);
            setRenderPercent(data.percent);
            setProcessingProgress(data.percent);
            setRenderStageLabel(
              data.stage === "compositing"
                ? "Host sedang merender Strip PNG Duo..."
                : data.stage === "encoding_gif"
                  ? "Host sedang meng-encode Dual-GIF..."
                  : "Host sedang mengunggah hasil ke Cloud...",
            );
          }
          break;
        }
        case "SESSION_COMPLETED": {
          if (roleRef.current !== "guest") break;
          const data = payload as RealtimeEventMap["SESSION_COMPLETED"];
          const parsedSessionId = sessionIdSchema.safeParse(data?.sessionId);
          if (!parsedSessionId.success) break;
          cleanupAllRoomResources();
          toast({
            variant: "success",
            title: "HASIL DUO SIAP DIBUKA!",
            description: "Mengarahkan ke halaman hasil & bagikan...",
          });
          router.push(`/s/${encodeURIComponent(parsedSessionId.data)}`);
          break;
        }
        case "SESSION_ABORTED": {
          const data = payload as RealtimeEventMap["SESSION_ABORTED"];
          if (roleRef.current !== "guest" && data.reason !== "peer_disconnected") {
            break;
          }
          cleanupAllRoomResources();
          toast({
            variant: "warning",
            title:
              data.reason === "session_timeout"
                ? "WAKTU SESI 5 MENIT HABIS"
                : "SESI ROOM DIAKHIRI HOST",
            description:
              "Semua pose sementara telah dibersihkan dari memori perangkat.",
          });
          router.push("/create?mode=duo");
          break;
        }
      }
    },
    [
      cleanupAllRoomResources,
      router,
      runGuestCountdownVisual,
      setBackground,
      setCaptureStatus,
      setCurrentPoseIndex,
      setFilter,
      setFrameStyle,
      setGrid,
      setProcessingProgress,
      setSessionRemainingSec,
      setStep,
      toast,
      updateTransforms,
    ],
  );

  // 1. Join Room API (`POST /api/rooms/[code]/join`) + Subscribe Supabase Realtime
  const joinAndInitializeRoom = useCallback(async () => {
    joinGenRef.current += 1;
    const myJoinGen = joinGenRef.current;
    setJoiningRoom(true);
    setRoomErrorKind(null);
    setRoomErrorMessage(null);

    try {
      const guestToken = getOrCreateGuestToken();
      const joined = await apiFetch<JoinRoomResponseData>(
        `/api/rooms/${encodeURIComponent(normalizedCode)}/join`,
        {
          method: "POST",
          body: JSON.stringify({ guestToken }),
        },
      );

      if (!isMountedRef.current || myJoinGen !== joinGenRef.current) {
        return;
      }

      setRoomId(joined.roomId);
      setMode("duo");
      setRoom(joined.code, joined.role);
      setGrid(joined.config.gridCols, joined.config.gridRows);
      setFrameStyle(joined.config.frameStyle);
      setBackground(joined.config.bgType, joined.config.bgValue);
      setFilter(joined.config.filter);
      updateTransforms({ swapPositions: joined.config.swapPositions });
      setStep(joined.status === "selecting_background" ? 3 : 2);
      setCaptureStatus("idle");
      if (cutoutStore.getPoseCount() === 0) {
        setCurrentPoseIndex(0);
      }
      setProcessingProgress(0);

      const remainingFromExpiry = Math.max(
        0,
        Math.min(
          joined.config.sessionLimitSec ?? DEFAULT_SESSION_LIMIT_SEC,
          Math.floor((new Date(joined.expiresAt).getTime() - Date.now()) / 1000),
        ),
      );
      setSessionRemainingSec(remainingFromExpiry);

      // Subscribe Supabase Realtime Broadcast + Presence
      if (channelRef.current) {
        await channelRef.current.unsubscribe();
      }
      if (!isMountedRef.current || myJoinGen !== joinGenRef.current) {
        return;
      }
      const nextChannel = createDuoRoomChannel({
        roomId: joined.roomId,
        role: joined.role,
        participantKey: guestToken,
        onEvent: handleRealtimeEvent,
        onPresenceRolesChange: (roles) => {
          const peerRole: BoothRole = joined.role === "host" ? "guest" : "host";
          setPeerPresenceOnline(roles.includes(peerRole));
        },
        onStatusChange: (status) => {
          setChannelStatus(status);
        },
      });
      nextChannel.subscribe();
      channelRef.current = nextChannel;
    } catch (err) {
      if (!isMountedRef.current || myJoinGen !== joinGenRef.current) {
        return;
      }
      if (err instanceof ApiClientError) {
        const errorKind = classifyRoomError(err.status, err.code);
        setRoomErrorKind(errorKind);
        setRoomErrorMessage(err.message);
        if (errorKind === "closed" || errorKind === "expired" || errorKind === "not_found") {
          setRoom(null);
        }
      } else {
        setRoomErrorKind("error");
        setRoomErrorMessage(
          "Gagal terhubung ke server room. Coba muat ulang sebentar lagi.",
        );
      }
    } finally {
      if (isMountedRef.current && myJoinGen === joinGenRef.current) {
        setJoiningRoom(false);
      }
    }
  }, [
    handleRealtimeEvent,
    normalizedCode,
    setBackground,
    setCaptureStatus,
    setCurrentPoseIndex,
    setFilter,
    setFrameStyle,
    setGrid,
    setMode,
    setProcessingProgress,
    setRoom,
    setSessionRemainingSec,
    setStep,
    updateTransforms,
  ]);

  useEffect(() => {
    isMountedRef.current = true;
    cutoutStore.clearAll();
    void joinAndInitializeRoom();
    return () => {
      isMountedRef.current = false;
      cleanupAllRoomResources();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedCode]);

  // 2. Koneksi Kamera Lokal + LiveKit WebRTC (dengan fallback lokal jika LiveKit server belum diset)
  const connectCameraAndLiveKit = useCallback(
    async (deviceId?: string) => {
      cameraConnectGenRef.current += 1;
      const myCameraGen = cameraConnectGenRef.current;
      stopLocalMediaStream();
      setIsDemoCamera(false);
      setCameraError(null);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          "Browser ini belum mendukung akses kamera secara langsung (getUserMedia tidak tersedia).",
        );
        setCameraModalMode("denied");
        setCameraModalOpen(true);
        return;
      }

      setCameraModalMode("requesting");

      const currentRoomId = roomIdRef.current;

      // Coba sambungkan ke LiveKit Cloud terlebih dulu bila roomId sudah siap
      if (currentRoomId) {
        try {
          const guestToken = getOrCreateGuestToken();
          const tokenData = await apiFetch<LivekitTokenResponseData>(
            "/api/livekit/token",
            {
              method: "POST",
              body: JSON.stringify({ roomId: currentRoomId, guestToken }),
            },
          );

          if (!isMountedRef.current || myCameraGen !== cameraConnectGenRef.current) {
            return;
          }

          if (!livekitRef.current) {
            livekitRef.current = new DuoLiveKitClient({
              onConnectionStateChange: setLivekitState,
              onLocalStreamReady: (stream) => {
                localStreamRef.current = stream;
                setCameraReady(true);
              },
              onRemoteVideoAttached: () => {
                remoteVideoReadyRef.current = true;
                setRemoteVideoReady(true);
              },
              onRemoteVideoDetached: () => {
                remoteVideoReadyRef.current = false;
                setRemoteVideoReady(false);
              },
              onPeerPresenceChange: setLivekitPeerConnected,
            });
          }

          livekitRef.current.attachLocalVideoElement(localVideoRef.current);
          livekitRef.current.attachRemoteVideoElement(remoteVideoRef.current);

          await livekitRef.current.connect({
            livekitUrl: tokenData.livekitUrl,
            token: tokenData.token,
            deviceId,
          });

          if (!isMountedRef.current || myCameraGen !== cameraConnectGenRef.current) {
            await livekitRef.current?.disconnect();
            livekitRef.current = null;
            return;
          }

          setCameraReady(true);
          setCameraModalOpen(false);

          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            if (isMountedRef.current && myCameraGen === cameraConnectGenRef.current) {
              setCameraDevices(devices.filter((d) => d.kind === "videoinput"));
            }
          } catch {
            // Abaikan
          }
          return;
        } catch (err) {
          // Bersihkan livekitRef agar fallback kamera lokal tidak tertutup cabang livekit kosong
          if (livekitRef.current) {
            await livekitRef.current.disconnect().catch(() => {});
            livekitRef.current = null;
          }
          if (!isMountedRef.current || myCameraGen !== cameraConnectGenRef.current) {
            return;
          }
          // Jika ditolak oleh user di browser (NotAllowedError), langsung tampilkan instruksi izin
          if (err instanceof DOMException && err.name === "NotAllowedError") {
            setCameraError(
              "Izin kamera ditolak oleh browser. Aktifkan izin kamera agar bisa foto bareng teman.",
            );
            setCameraModalMode("denied");
            setCameraModalOpen(true);
            return;
          }
          // Jika LiveKit belum terkonfigurasi di env lokal, fallback mulus ke kamera lokal native!
          setLivekitState("unavailable");
        }
      }

      // Fallback kamera lokal 60fps native (audio OFF)
      try {
        const videoConstraints: MediaTrackConstraints = deviceId
          ? {
              deviceId: { exact: deviceId },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            }
          : {
              facingMode: "user",
              width: { ideal: 1280 },
              height: { ideal: 960 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        if (!isMountedRef.current || myCameraGen !== cameraConnectGenRef.current) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        localStreamRef.current = stream;

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          await localVideoRef.current.play().catch(() => {});
        }

        if (!isMountedRef.current || myCameraGen !== cameraConnectGenRef.current) {
          return;
        }

        setCameraReady(true);
        setCameraModalOpen(false);

        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          if (isMountedRef.current && myCameraGen === cameraConnectGenRef.current) {
            setCameraDevices(devices.filter((d) => d.kind === "videoinput"));
          }
        } catch {
          // Abaikan
        }
      } catch (error) {
        if (!isMountedRef.current || myCameraGen !== cameraConnectGenRef.current) {
          return;
        }
        const message =
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Izin kamera ditolak oleh browser. Aktifkan izin kamera agar bisa foto bareng teman."
            : error instanceof DOMException && error.name === "NotFoundError"
              ? "Kamera tidak ditemukan di perangkat ini. Kamu tetap bisa mencoba lewat Mode Demo Kamera!"
              : "Kamera belum bisa diakses saat ini. Pastikan tidak sedang dipakai aplikasi lain.";
        setCameraError(message);
        setCameraModalMode("denied");
        setCameraModalOpen(true);
      }
    },
    [stopLocalMediaStream],
  );

  // Pre-Permission Gate (IZIN_KAMERA.EXE) setelah room berhasil dimuat
  useEffect(() => {
    if (joiningRoom || roomErrorKind || !roomId) return;
    let active = true;

    async function checkPermission() {
      if (typeof navigator === "undefined" || !navigator.mediaDevices) {
        setCameraModalMode("denied");
        setCameraModalOpen(true);
        return;
      }

      if (navigator.permissions && typeof navigator.permissions.query === "function") {
        try {
          const status = await navigator.permissions.query({
            name: "camera" as PermissionName,
          });
          if (!active) return;
          if (status.state === "granted") {
            void connectCameraAndLiveKit();
            return;
          }
          if (status.state === "denied") {
            setCameraError(
              "Izin kamera saat ini diblokir di browser. Aktifkan kembali lewat ikon gembok di bilah alamat.",
            );
            setCameraModalMode("denied");
            setCameraModalOpen(true);
            return;
          }
        } catch {
          // Safari tidak mendukung permissions.query("camera")
        }
      }

      if (active) {
        setCameraModalMode("prompt");
        setCameraModalOpen(true);
      }
    }

    void checkPermission();
    return () => {
      active = false;
    };
  }, [connectCameraAndLiveKit, joiningRoom, roomErrorKind, roomId]);

  // Pasang ulang video ref setiap kembali ke Langkah 2 atau setelah swapPositions
  useEffect(() => {
    if (activeStep !== 2 || isDemoCamera) return;
    if (livekitRef.current) {
      livekitRef.current.attachLocalVideoElement(localVideoRef.current);
      livekitRef.current.attachRemoteVideoElement(remoteVideoRef.current);
    } else if (localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      void localVideoRef.current.play().catch(() => {});
    }
  }, [activeStep, isDemoCamera, transforms.swapPositions, cameraReady]);

  // Loop animasi Mode Demo Kamera (untuk perangkat tanpa webcam / pengujian lokal)
  useEffect(() => {
    if (activeStep !== 2 || !isDemoCamera) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    let lastTs = 0;
    const loop = (now: number) => {
      rafRef.current = requestAnimationFrame(loop);
      if (now - lastTs < 50) return;
      lastTs = now;

      const canvas = demoCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const t = transformsRef.current;
      drawDemoParticipant(ctx, canvas.width, canvas.height, now, {
        mirror: t.mirror,
        scale: t.scale,
        variant: roleRef.current,
      });
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [activeStep, isDemoCamera]);

  // 3. Session Timer 05:00 + Broadcast SESSION_TIMER_SYNC tiap 10 detik dari Host (jeda saat upload/render)
  useEffect(() => {
    if (joiningRoom || roomErrorKind || !roomId) return;
    if (
      renderModalOpen &&
      (renderStage === "compositing" ||
        renderStage === "encoding_gif" ||
        renderStage === "uploading" ||
        renderStage === "local_ready")
    ) {
      return;
    }

    const intervalId = window.setInterval(() => {
      const currentSec = useBoothStore.getState().sessionRemainingSec;
      if (currentSec <= 1) {
        setSessionRemainingSec(0);
        window.clearInterval(intervalId);
        void (async () => {
          if (roleRef.current === "host") {
            await Promise.race([
              channelRef.current?.broadcast("SESSION_ABORTED", {
                reason: "session_timeout",
              }) ?? Promise.resolve(),
              waitMs(350),
            ]);
            void patchRoomServer({ status: "expired" });
          }
          cleanupAllRoomResources();
          toast({
            variant: "warning",
            title: "WAKTU SESI 5 MENIT HABIS",
            description:
              "Room otomatis ditutup demi menjaga privasi & memori. Buat room baru kapan saja!",
          });
          router.push("/create?mode=duo");
        })();
        return;
      }

      const nextSec = currentSec - 1;
      setSessionRemainingSec(nextSec);

      if (roleRef.current === "host" && nextSec % 10 === 0) {
        void channelRef.current?.broadcast("SESSION_TIMER_SYNC", {
          remainingSec: nextSec,
          expiresAtTs: Date.now() + nextSec * 1000,
        });
      }
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [
    cleanupAllRoomResources,
    joiningRoom,
    patchRoomServer,
    renderModalOpen,
    renderStage,
    roomErrorKind,
    roomId,
    router,
    setSessionRemainingSec,
    toast,
  ]);

  // Helper: membuat thumbnail kecil ObjectURL untuk STRIP_KAMU.EXE
  const createPoseThumbnailUrl = useCallback(
    async (bitmap: ImageBitmap): Promise<string> => {
      const thumbCanvas = document.createElement("canvas");
      thumbCanvas.width = 320;
      thumbCanvas.height = 240;
      try {
        const ctx = thumbCanvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#FFF5F8";
          ctx.fillRect(0, 0, 320, 240);
          ctx.drawImage(bitmap, 0, 0, 320, 240);
        }
        const blob = await new Promise<Blob | null>((resolve) =>
          thumbCanvas.toBlob(resolve, "image/png"),
        );
        if (!blob) return "";
        return URL.createObjectURL(blob);
      } finally {
        thumbCanvas.width = 0;
        thumbCanvas.height = 0;
      }
    },
    [],
  );

  // Helper: menangkap 1 frame gabungan Duo (Host + Tamu, menghormati swapPositions & transform)
  const captureCurrentDuoBitmap = useCallback(
    async (width: number, height: number): Promise<ImageBitmap> => {
      const localSource: HTMLVideoElement | HTMLCanvasElement | null = isDemoCamera
        ? demoCanvasRef.current
        : localVideoRef.current;
      const remoteSource: HTMLVideoElement | null = remoteVideoReadyRef.current
        ? remoteVideoRef.current
        : null;

      const myTransform: ParticipantVisualTransform = {
        mirror: transformsRef.current.mirror,
        scale: transformsRef.current.scale,
        offsetX: transformsRef.current.offsetX,
        offsetY: transformsRef.current.offsetY,
      };
      const otherTransform = peerTransformRef.current;

      const hostSource = isHost ? localSource : remoteSource;
      const guestSource = isHost ? remoteSource : localSource;
      const hostTransform = isHost ? myTransform : otherTransform;
      const guestTransform = isHost ? otherTransform : myTransform;

      return captureDuoCompositeBitmap(width, height, {
        hostSource,
        guestSource,
        hostTransform,
        guestTransform,
        swapPositions: transformsRef.current.swapPositions,
      });
    },
    [isDemoCamera, isHost],
  );

  // 4. Host Capture 1 Pose per klik + broadcast COUNTDOWN_START & POSE_CAPTURED
  const captureSingleDuoPose = useCallback(
    async (poseIdx: number) => {
      if (!isHost) return;
      if (!cameraReady && !isDemoCamera) {
        setCameraModalOpen(true);
        return;
      }

      const layout = computeGridLayout(gridCols, gridRows);
      const gifConfig = getGifSamplingConfig(layout.poseCount);

      captureCancelledRef.current = false;
      setCaptureStatus("countdown");
      setCurrentPoseIndex(poseIdx);

      void patchRoomServer({ status: "capturing" });
      void channelRef.current?.broadcast("COUNTDOWN_START", {
        poseIndex: poseIdx,
        totalPoses: layout.poseCount,
        countdownSec: COUNTDOWN_SECONDS,
        startAtServerTs: Date.now(),
      });

      const clipFrames: ImageBitmap[] = [];
      let clipTimerId: number | null = null;
      let samplingClosed = false;

      const captureOneDuoClipFrame = () => {
        if (
          samplingClosed ||
          captureCancelledRef.current ||
          clipFrames.length >= gifConfig.framesPerPose
        ) {
          return;
        }
        void captureCurrentDuoBitmap(CLIP_FRAME_WIDTH, CLIP_FRAME_HEIGHT)
          .then((bitmap) => {
            if (
              samplingClosed ||
              captureCancelledRef.current ||
              clipFrames.length >= gifConfig.framesPerPose
            ) {
              bitmap.close();
              return;
            }
            clipFrames.push(bitmap);
          })
          .catch(() => {});
      };

      // Jadwalkan awal rekaman klip tepat pada (countdownMs - recordWindowMs) agar 2x3 (800ms) & semua grid akurat!
      const clipStartDelayMs = Math.max(
        0,
        COUNTDOWN_SECONDS * 1000 - gifConfig.recordWindowMs,
      );
      const clipStartTimeoutId = window.setTimeout(() => {
        if (samplingClosed || captureCancelledRef.current) return;
        setIsRecordingClip(true);
        captureOneDuoClipFrame();
        clipTimerId = window.setInterval(captureOneDuoClipFrame, GIF_FRAME_DELAY_MS);
      }, clipStartDelayMs);

      for (let sec = COUNTDOWN_SECONDS; sec >= 1; sec -= 1) {
        if (captureCancelledRef.current) break;
        setCountdownValue(sec);
        await waitMs(1000);
      }

      samplingClosed = true;
      window.clearTimeout(clipStartTimeoutId);
      if (clipTimerId !== null) {
        window.clearInterval(clipTimerId);
        clipTimerId = null;
      }
      setIsRecordingClip(false);
      setCountdownValue(null);

      if (captureCancelledRef.current) {
        for (const bmp of clipFrames) bmp.close();
        clipFrames.length = 0;
        setCaptureStatus("idle");
        return;
      }

      setCaptureStatus("capturing");
      setShutterFlash(true);
      window.setTimeout(() => setShutterFlash(false), 240);

      const staticBitmap = await captureCurrentDuoBitmap(
        layout.slotWidth,
        layout.slotHeight,
      );

      if (captureCancelledRef.current) {
        staticBitmap.close();
        for (const bmp of clipFrames) bmp.close();
        clipFrames.length = 0;
        setCaptureStatus("idle");
        return;
      }

      if (clipFrames.length === 0) {
        const fallback = await captureCurrentDuoBitmap(
          CLIP_FRAME_WIDTH,
          CLIP_FRAME_HEIGHT,
        );
        if (captureCancelledRef.current) {
          fallback.close();
          staticBitmap.close();
          setCaptureStatus("idle");
          return;
        }
        clipFrames.push(fallback);
      }

      const poseMemory: CapturedPoseMemory = {
        poseIndex: poseIdx,
        staticCutout: staticBitmap,
        clipCutouts: clipFrames,
        hasTransparency: false,
        capturedAt: Date.now(),
      };

      cutoutStore.setPose(poseMemory);
      pendingArtifactsRef.current = null;

      const thumbUrl = await createPoseThumbnailUrl(staticBitmap);
      if (captureCancelledRef.current) {
        if (thumbUrl) URL.revokeObjectURL(thumbUrl);
        setCaptureStatus("idle");
        return;
      }

      setPoseThumbnailUrl(poseIdx, thumbUrl || null);
      setLastCapturedPoseIndex(poseIdx);
      setPosesRevision((rev) => rev + 1);

      void channelRef.current?.broadcast("POSE_CAPTURED", {
        poseIndex: poseIdx,
      });

      const nextCount = cutoutStore.getPoseCount();
      if (nextCount >= totalPoses) {
        setCurrentPoseIndex(poseIdx);
        setCaptureStatus("review");
      } else {
        setCurrentPoseIndex(Math.min(poseIdx + 1, totalPoses - 1));
        setCaptureStatus("idle");
      }
    },
    [
      cameraReady,
      captureCurrentDuoBitmap,
      createPoseThumbnailUrl,
      gridCols,
      gridRows,
      isDemoCamera,
      isHost,
      patchRoomServer,
      setCaptureStatus,
      setCurrentPoseIndex,
      setPoseThumbnailUrl,
      totalPoses,
    ],
  );

  // 5. Transisi Langkah 2 -> 3 dengan Cut-Scene Scanner Web Worker (`HAPUS_LATAR_AI.EXE` HD + MediaPipe GIF batch)
  const proceedToBackgroundStep = useCallback(
    async (forceRun = false) => {
      if (!isHost) return;
      if (isDemoCamera || (!forceRun && cutoutStore.areAllPosesTransparent(totalPoses))) {
        setStepDirection(1);
        setStep(3);
        void channelRef.current?.broadcast("STEP_CHANGED", { step: 3 });
        void patchRoomServer({ status: "selecting_background" });
        return;
      }

      const layout = computeGridLayout(gridCols, gridRows);
      const generation = sessionGenerationRef.current;
      bgSkipRef.current = false;

      const alreadyClean: number[] = [];
      for (let i = 0; i < totalPoses; i += 1) {
        if (cutoutStore.getPose(i)?.hasTransparency) {
          alreadyClean.push(i);
        }
      }

      setBgCleanedIndices(alreadyClean);
      setBgActivePoseIdx(0);
      setBgProgressPercent(
        Math.max(4, Math.round((alreadyClean.length / totalPoses) * 100)),
      );
      setBgProgressText("Memulai pemindai AI HD Duo...");
      setBgModalOpen(true);

      let progressTimerId: number | null = null;
      try {
        for (let poseIdx = 0; poseIdx < totalPoses; poseIdx += 1) {
          if (bgSkipRef.current || generation !== sessionGenerationRef.current) {
            break;
          }
          const pose = cutoutStore.getPose(poseIdx);
          if (!pose || pose.hasTransparency) continue;

          setBgActivePoseIdx(poseIdx);
          setBgProgressText(`Memindai Pose ${poseIdx + 1} dari ${totalPoses}...`);

          const segStart = (poseIdx / totalPoses) * 82;
          const segEnd = ((poseIdx + 1) / totalPoses) * 82;
          const segSoftCap = segStart + (segEnd - segStart) * 0.9;
          let localPct = Math.max(segStart + 2, segStart);
          setBgProgressPercent(Math.round(localPct));

          let isDownloading = false;
          progressTimerId = window.setInterval(() => {
            if (
              bgSkipRef.current ||
              generation !== sessionGenerationRef.current ||
              isDownloading
            ) {
              return;
            }
            const remaining = segSoftCap - localPct;
            if (remaining > 0.35) {
              localPct += Math.max(0.45, remaining * 0.08);
              setBgProgressPercent(Math.min(99, Math.round(localPct)));
            }
          }, 180);

          let hdBitmap: ImageBitmap | null = null;
          try {
            hdBitmap = await removeBackgroundHdFromBitmap(
              pose.staticCutout,
              layout.slotWidth,
              layout.slotHeight,
              ({ phase, ratio }) => {
                if (
                  bgSkipRef.current ||
                  generation !== sessionGenerationRef.current
                ) {
                  return;
                }
                if (phase === "download" && ratio > 0 && ratio < 1) {
                  isDownloading = true;
                  const dlPct = segStart + (segEnd - segStart) * ratio * 0.5;
                  localPct = Math.max(localPct, dlPct);
                  setBgProgressPercent(Math.min(99, Math.round(localPct)));
                  setBgProgressText(
                    `Mengunduh model AI HD (${Math.round(ratio * 100)}%)...`,
                  );
                } else {
                  isDownloading = false;
                  setBgProgressText(
                    `Memindai Pose ${poseIdx + 1} dari ${totalPoses}...`,
                  );
                }
              },
            );
          } finally {
            if (progressTimerId !== null) {
              window.clearInterval(progressTimerId);
              progressTimerId = null;
            }
          }

          if (!hdBitmap) continue;
          if (bgSkipRef.current || generation !== sessionGenerationRef.current) {
            hdBitmap.close();
            break;
          }

          const updated = cutoutStore.updateStaticCutout(poseIdx, hdBitmap, true);
          if (updated) {
            const hdThumbUrl = await createPoseThumbnailUrl(hdBitmap);
            if (
              bgSkipRef.current ||
              generation !== sessionGenerationRef.current
            ) {
              if (hdThumbUrl) URL.revokeObjectURL(hdThumbUrl);
              break;
            }
            setPoseThumbnailUrl(poseIdx, hdThumbUrl || null);
            setBgCleanedIndices((prev) =>
              prev.includes(poseIdx) ? prev : [...prev, poseIdx],
            );
            setPosesRevision((rev) => rev + 1);
          }
          setBgProgressPercent(Math.round(segEnd));
        }

        // Opsi 1A-Batch: Bebaskan worker ONNX HD dulu, lalu potong latar frame klip Dual-GIF via MediaPipe
        abortHdRemovalWorker();
        if (!bgSkipRef.current && generation === sessionGenerationRef.current) {
          setBgProgressText("Memotong latar animasi Dual-GIF (MediaPipe)...");
          await processClipCutoutsBatch({
            poseCount: totalPoses,
            store: cutoutStore,
            isCancelled: () =>
              bgSkipRef.current ||
              generation !== sessionGenerationRef.current ||
              !isMountedRef.current,
            onProgress: (done, total) => {
              const pct = 82 + Math.round((done / Math.max(1, total)) * 17);
              setBgProgressPercent(Math.min(99, pct));
              setBgProgressText(
                `Memotong latar Dual-GIF (${done}/${total} frame)...`,
              );
            },
          });
        }

        if (!bgSkipRef.current && generation === sessionGenerationRef.current) {
          setBgActivePoseIdx(totalPoses);
          setBgProgressPercent(100);
          setBgProgressText("Semua latar bersih! Menuju Atur Latar...");
          await waitMs(420);
        }
      } finally {
        if (progressTimerId !== null) {
          window.clearInterval(progressTimerId);
        }
        abortHdRemovalWorker();
        disposeSelfieSegmenter();
        if (generation === sessionGenerationRef.current && !bgSkipRef.current) {
          setBgModalOpen(false);
          setCaptureStatus("review");
          setStepDirection(1);
          setStep(3);
          void channelRef.current?.broadcast("STEP_CHANGED", { step: 3 });
          void patchRoomServer({ status: "selecting_background" });
        }
      }
    },
    [
      createPoseThumbnailUrl,
      gridCols,
      gridRows,
      isDemoCamera,
      isHost,
      patchRoomServer,
      setCaptureStatus,
      setPoseThumbnailUrl,
      setStep,
      totalPoses,
    ],
  );

  function handleSkipBgRemoval() {
    bgSkipRef.current = true;
    abortHdRemovalWorker();
    disposeSelfieSegmenter();
    setBgModalOpen(false);
    setCaptureStatus("review");
    setStepDirection(1);
    setStep(3);
    void channelRef.current?.broadcast("STEP_CHANGED", { step: 3 });
    void patchRoomServer({ status: "selecting_background" });
  }

  // Kontrol pribadi & Host
  function broadcastMyTransform(next: { mirror: boolean; scale: number }) {
    void channelRef.current?.broadcast("PARTICIPANT_TRANSFORM", {
      role,
      mirror: next.mirror,
      scale: next.scale,
      offsetX: transforms.offsetX,
      offsetY: transforms.offsetY,
      bgRemovalEnabled: transforms.bgRemovalEnabled,
    });
  }

  function handleToggleMirror() {
    const nextMirror = !transforms.mirror;
    updateTransforms({ mirror: nextMirror });
    broadcastMyTransform({ mirror: nextMirror, scale: transforms.scale });
  }

  function handleScaleChange(scale: number) {
    updateTransforms({ scale });
    broadcastMyTransform({ mirror: transforms.mirror, scale });
  }

  function handleSwapPositions() {
    if (!isHost) return;
    const nextSwap = !transforms.swapPositions;
    updateTransforms({ swapPositions: nextSwap });
    void channelRef.current?.broadcast("ROOM_CONFIG_UPDATED", {
      gridCols,
      gridRows,
      frameStyle,
      swapPositions: nextSwap,
    });
    void patchRoomServer({ config: { swapPositions: nextSwap } });
  }

  function handleSwitchCamera() {
    if (cameraDevices.length < 2) return;
    const nextIdx = (activeDeviceIndex + 1) % cameraDevices.length;
    setActiveDeviceIndex(nextIdx);
    const nextDevice = cameraDevices[nextIdx];
    if (!nextDevice) return;
    if (livekitRef.current && livekitState === "connected") {
      void livekitRef.current.switchCamera(nextDevice.deviceId);
    } else {
      void connectCameraAndLiveKit(nextDevice.deviceId);
    }
  }

  function handleStartCapture() {
    if (!isHost) return;
    let nextIdx = -1;
    for (let i = 0; i < totalPoses; i += 1) {
      if (!cutoutStore.getPose(i)) {
        nextIdx = i;
        break;
      }
    }
    if (nextIdx === -1) return;

    if (lastCapturedPoseIndex !== null) {
      toast({
        variant: "info",
        title: `POSE #${lastCapturedPoseIndex + 1} DIKUNCI`,
        description: `Melanjutkan ke Pose #${nextIdx + 1}. Pose sebelumnya tidak dapat diubah lagi.`,
      });
      setLastCapturedPoseIndex(null);
    }

    void captureSingleDuoPose(nextIdx);
  }

  function handleRetakeLastPose() {
    if (!isHost || lastCapturedPoseIndex === null || isTakingPhoto) return;
    const targetIdx = lastCapturedPoseIndex;
    cutoutStore.clearPose(targetIdx);
    pendingArtifactsRef.current = null;
    setPoseThumbnailUrl(targetIdx, null);
    setLastCapturedPoseIndex(null);
    setPosesRevision((rev) => rev + 1);
    void captureSingleDuoPose(targetIdx);
  }

  function handleRetakeAll() {
    if (!isHost) return;
    captureCancelledRef.current = true;
    bgSkipRef.current = true;
    sessionGenerationRef.current += 1;
    abortHdRemovalWorker();
    disposeSelfieSegmenter();
    setBgModalOpen(false);
    setBgCleanedIndices([]);
    setLastCapturedPoseIndex(null);
    cutoutStore.clearAll();
    revokeAllThumbnails();
    pendingArtifactsRef.current = null;
    setCurrentPoseIndex(0);
    setCaptureStatus("idle");
    setPosesRevision((rev) => rev + 1);
    setStepDirection(-1);
    setStep(2);
    void channelRef.current?.broadcast("STEP_CHANGED", { step: 2 });
    void patchRoomServer({ status: "active" });
  }

  function handleSelectBackground(
    nextType: BackgroundCategory | "custom",
    nextValue: string,
  ) {
    setBackground(nextType, nextValue);
    pendingArtifactsRef.current = null;
    if (isHost) {
      void channelRef.current?.broadcast("BACKGROUND_UPDATED", {
        bgType: nextType,
        bgValue: nextValue,
        filter,
      });
      void patchRoomServer({
        config: { bgType: nextType, bgValue: nextValue },
      });
    }
  }

  function handleSelectFilter(nextFilter: BoothFilter) {
    setFilter(nextFilter);
    pendingArtifactsRef.current = null;
    if (isHost) {
      void channelRef.current?.broadcast("BACKGROUND_UPDATED", {
        bgType,
        bgValue,
        filter: nextFilter,
      });
      void patchRoomServer({ config: { filter: nextFilter } });
    }
  }

  function handleUseDemoCamera() {
    cameraConnectGenRef.current += 1;
    if (livekitRef.current) {
      void livekitRef.current.disconnect();
      livekitRef.current = null;
    }
    stopLocalMediaStream();
    setIsDemoCamera(true);
    setCameraReady(true);
    setCameraError(null);
    setCameraModalOpen(false);
    toast({
      variant: "info",
      title: "MODE DEMO KAMERA AKTIF",
      description:
        "Karakter 16-bit siap digunakan untuk menguji ruang foto Duo & alur simpan!",
    });
  }

  async function handleCopyRoomField(field: "code" | "link") {
    const value = field === "code" ? normalizedCode : inviteUrl;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      toast({
        variant: "success",
        title: field === "code" ? "KODE ROOM DISALIN!" : "LINK UNDANGAN DISALIN!",
        description:
          field === "code"
            ? `Kirim kode #${normalizedCode} ke temanmu.`
            : "Temanmu cukup klik tautan ini untuk langsung bergabung!",
      });
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast({
        variant: "warning",
        title: "SALIN MANUAL",
        description: value,
      });
    }
  }

  async function handleReconnect() {
    setReconnecting(true);
    try {
      await joinAndInitializeRoom();
      if (!isDemoCamera) {
        await connectCameraAndLiveKit();
      }
    } finally {
      setReconnecting(false);
    }
  }

  async function handleRequestLeave() {
    if (capturedCount > 0 || activeStep === 3) {
      setExitModalOpen(true);
      return;
    }
    if (isHost) {
      await Promise.race([
        channelRef.current?.broadcast("SESSION_ABORTED", {
          reason: "host_cancelled",
        }) ?? Promise.resolve(),
        waitMs(350),
      ]);
      void patchRoomServer({ status: "closed" });
    }
    cleanupAllRoomResources();
    setRoom(null);
    router.push("/create?mode=duo");
  }

  async function handleConfirmExit() {
    setExitModalOpen(false);
    if (isHost) {
      await Promise.race([
        channelRef.current?.broadcast("SESSION_ABORTED", {
          reason: "host_cancelled",
        }) ?? Promise.resolve(),
        waitMs(350),
      ]);
      void patchRoomServer({ status: "closed" });
    }
    cleanupAllRoomResources();
    setRoom(null);
    router.push("/create?mode=duo");
  }

  // 6. Host-Only Upload ke Supabase Storage Signed URL (`mode: "duo"`, `roomId`)
  const uploadDuoArtifactsToCloud = useCallback(
    async (artifacts: PendingRenderedArtifacts) => {
      if (!isHost || !roomId) return;
      setRenderStage("uploading");
      setRenderStageLabel("Menginisialisasi sesi Duo & URL unggah...");
      setRenderPercent(82);
      setProcessingProgress(82);
      setRenderError(null);
      void channelRef.current?.broadcast("PROCESSING_PROGRESS", {
        stage: "uploading",
        percent: 82,
      });

      try {
        const guestToken = getOrCreateGuestToken();
        const initData = await apiFetch<InitSessionResponseData>(
          "/api/sessions/init",
          {
            method: "POST",
            body: JSON.stringify({
              mode: "duo",
              roomId,
              gridCols,
              gridRows,
              frameStyle,
              backgroundId: bgValue,
              poseCount: totalPoses,
              highlightGifDurationMs: artifacts.highlightDurationMs,
              liveStripGifDurationMs: artifacts.liveStripDurationMs,
              guestToken,
            }),
          },
        );

        setRenderStageLabel("Mengunggah Strip PNG & Dual-GIF ke Storage...");
        setRenderPercent(89);
        setProcessingProgress(89);
        void channelRef.current?.broadcast("PROCESSING_PROGRESS", {
          stage: "uploading",
          percent: 89,
        });

        const supabase = createSupabaseBrowserClient();
        const storageBucket = supabase.storage.from(initData.bucket);

        const [stripRes, highlightRes, liveStripRes] = await Promise.all([
          storageBucket.uploadToSignedUrl(
            initData.uploads.strip.path,
            initData.uploads.strip.token,
            artifacts.stripBlob,
            { contentType: "image/png" },
          ),
          storageBucket.uploadToSignedUrl(
            initData.uploads.highlightGif.path,
            initData.uploads.highlightGif.token,
            artifacts.highlightBlob,
            { contentType: "image/gif" },
          ),
          storageBucket.uploadToSignedUrl(
            initData.uploads.liveStripGif.path,
            initData.uploads.liveStripGif.token,
            artifacts.liveStripBlob,
            { contentType: "image/gif" },
          ),
        ]);

        if (stripRes.error || highlightRes.error || liveStripRes.error) {
          throw new Error(
            stripRes.error?.message ??
              highlightRes.error?.message ??
              liveStripRes.error?.message ??
              "Sebagian file gagal masuk ke Supabase Storage.",
          );
        }

        setRenderStageLabel("Menyelesaikan sesi & menyinkronkan ke teman...");
        setRenderPercent(96);
        setProcessingProgress(96);
        void channelRef.current?.broadcast("PROCESSING_PROGRESS", {
          stage: "uploading",
          percent: 96,
        });

        const completed = await apiFetch<CompleteSessionResponseData>(
          `/api/sessions/${initData.sessionId}/complete`,
          {
            method: "POST",
            body: JSON.stringify({ guestToken }),
          },
        );

        if (!isMountedRef.current) return;
        setRenderPercent(100);
        setProcessingProgress(100);
        setCaptureStatus("completed");

        // Kirim SESSION_COMPLETED agar Tamu ikut otomatis pindah ke /s/[id]
        // (Status room sudah diubah menjadi "completed" oleh POST /api/sessions/[id]/complete)
        await channelRef.current?.broadcast("SESSION_COMPLETED", {
          sessionId: completed.sessionId,
          shareUrl: completed.shareUrl,
        });

        cleanupAllRoomResources();
        toast({
          variant: "success",
          title: "STRIP DUO & DUAL-GIF TERSIMPAN!",
          description: "Tautan hasil aktif selama 7 hari.",
        });
        router.push(`/s/${completed.sessionId}`);
      } catch (error) {
        const errMessage =
          error instanceof Error
            ? error.message
            : "Gagal mengunggah hasil Duo. Pose masih aman di memori perangkat.";
        setRenderError(errMessage);
        setRenderStage("error");
        // Bebaskan Tamu dari modal MEMPROSES_HASIL.EXE yang non-dismissible bila Host gagal unggah
        void channelRef.current?.broadcast("STEP_CHANGED", { step: 3 });
      }
    },
    [
      bgValue,
      cleanupAllRoomResources,
      frameStyle,
      gridCols,
      gridRows,
      isHost,
      roomId,
      router,
      setCaptureStatus,
      setProcessingProgress,
      toast,
      totalPoses,
    ],
  );

  async function handleSaveAndProcess() {
    if (!isHost) return;
    const poses = Array.from({ length: totalPoses }, (_, idx) =>
      cutoutStore.getPose(idx),
    );
    if (poses.some((p) => !p)) {
      toast({
        variant: "warning",
        title: "POSE BELUM LENGKAP",
        description: `Ambil seluruh ${totalPoses} pose terlebih dahulu sebelum memproses hasil.`,
      });
      return;
    }

    setCaptureStatus("processing");
    setRenderModalOpen(true);
    setRenderStage("compositing");
    setRenderStageLabel("Merender Strip PNG Duo resolusi penuh...");
    setRenderPercent(12);
    setProcessingProgress(12);
    setRenderError(null);

    void patchRoomServer({ status: "processing" });
    void channelRef.current?.broadcast("PROCESSING_PROGRESS", {
      stage: "compositing",
      percent: 12,
    });

    let didComplete = false;
    try {
      const stripBlob = await composeFinalStripPngBlob({
        gridCols,
        gridRows,
        frameStyle,
        backgroundId: bgValue,
        filter,
        poses,
      });

      setRenderPercent(26);
      setProcessingProgress(26);
      setRenderStage("encoding_gif");
      setRenderStageLabel("Merender & meng-encode Highlight GIF...");
      void channelRef.current?.broadcast("PROCESSING_PROGRESS", {
        stage: "encoding_gif",
        percent: 30,
      });

      if (!gifWorkerRef.current) {
        gifWorkerRef.current = new GifWorkerClient();
      }
      const worker = gifWorkerRef.current;

      // Render & encode berurutan (Highlight -> Live-Strip) agar puncak RAM mobile turun ~70%
      const highlightPayload = composeHighlightGifFrames({
        gridCols,
        gridRows,
        frameStyle,
        backgroundId: bgValue,
        filter,
        poses,
      });

      const highlightResult = await worker.encodeGif(
        "highlight",
        highlightPayload,
        (pct) => {
          const mapped = 30 + Math.round(pct * 0.24);
          setRenderPercent(mapped);
          setProcessingProgress(mapped);
        },
      );

      setRenderStageLabel("Merender & meng-encode Live-Strip GIF...");
      void channelRef.current?.broadcast("PROCESSING_PROGRESS", {
        stage: "encoding_gif",
        percent: 56,
      });

      const liveStripPayload = await composeLiveStripGifFrames({
        gridCols,
        gridRows,
        frameStyle,
        backgroundId: bgValue,
        filter,
        poses,
      });

      const liveStripResult = await worker.encodeGif(
        "live-strip",
        liveStripPayload,
        (pct) => {
          const mapped = 56 + Math.round(pct * 0.22);
          setRenderPercent(mapped);
          setProcessingProgress(mapped);
        },
      );

      if (gifWorkerRef.current) {
        gifWorkerRef.current.terminate();
        gifWorkerRef.current = null;
      }

      const artifacts: PendingRenderedArtifacts = {
        stripBlob,
        highlightBlob: highlightResult.blob,
        liveStripBlob: liveStripResult.blob,
        highlightDurationMs: highlightResult.durationMs,
        liveStripDurationMs: liveStripResult.durationMs,
      };
      pendingArtifactsRef.current = artifacts;

      await uploadDuoArtifactsToCloud(artifacts);
      didComplete = useBoothStore.getState().captureStatus === "completed";
    } catch (error) {
      setRenderError(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat memproses foto strip & Dual-GIF Duo.",
      );
      setRenderStage("error");
      // Bebaskan Tamu dari modal MEMPROSES_HASIL.EXE yang non-dismissible bila Host gagal
      void channelRef.current?.broadcast("STEP_CHANGED", { step: 3 });
    } finally {
      if (gifWorkerRef.current) {
        gifWorkerRef.current.terminate();
        gifWorkerRef.current = null;
      }
      if (!didComplete) {
        setCaptureStatus("review");
      }
    }
  }

  function handleRetryUpload() {
    const cached = pendingArtifactsRef.current;
    if (cached) {
      void uploadDuoArtifactsToCloud(cached);
    } else {
      void handleSaveAndProcess();
    }
  }

  // Tentukan jenis OfflineBanner aktif (prioritas: offline -> reconnecting -> peer_left -> info livekit)
  const activeBannerKind: OfflineBannerKind | null = useMemo(() => {
    if (!isBrowserOnline) return "browser_offline";
    if (
      livekitState === "reconnecting" ||
      channelStatus === "CHANNEL_ERROR" ||
      channelStatus === "TIMED_OUT"
    ) {
      return "reconnecting";
    }
    if (peerEverJoined && !peerConnected) {
      return "peer_left";
    }
    if (livekitState === "unavailable" && !dismissedLivekitNotice && !isDemoCamera) {
      return "livekit_unavailable";
    }
    return null;
  }, [
    channelStatus,
    dismissedLivekitNotice,
    isBrowserOnline,
    isDemoCamera,
    livekitState,
    peerConnected,
    peerEverJoined,
  ]);

  const currentPoses = useMemo(() => {
    void posesRevision;
    return Array.from({ length: totalPoses }, (_, index) =>
      cutoutStore.getPose(index),
    );
  }, [posesRevision, totalPoses]);

  const hasTransparency = useMemo(() => {
    void posesRevision;
    return cutoutStore.areAllPosesTransparent(totalPoses);
  }, [posesRevision, totalPoses]);

  const activeBgLabel = useMemo(() => {
    const preset = BACKGROUND_PRESETS.find((p) => p.id === bgValue);
    return preset ? preset.name : bgValue.toUpperCase();
  }, [bgValue]);

  const activeFilterLabel = useMemo(() => {
    const found = BOOTH_FILTERS.find((f) => f.id === filter);
    return found ? found.label : filter;
  }, [filter]);

  // Menentukan sisi kiri vs kanan (swapPositions: false => Host kiri, Guest kanan)
  const localIsLeft = isHost
    ? !transforms.swapPositions
    : transforms.swapPositions;

  // Tampilan Error Room (404 / 410 / 409 Penuh / 409 Ditutup)
  if (!joiningRoom && roomErrorKind) {
    const errorMeta: Record<
      RoomAccessErrorKind,
      { title: string; badge: string; heading: string; desc: string }
    > = {
      not_found: {
        title: "ROOM_TIDAK_DITEMUKAN.EXE",
        badge: "HTTP 404 • KODE SALAH",
        heading: "ROOM TIDAK DITEMUKAN",
        desc:
          roomErrorMessage ??
          `Kode room #${normalizedCode} tidak ditemukan. Periksa kembali ejaan kode dari temanmu.`,
      },
      expired: {
        title: "ROOM_KEDALUWARSA.EXE",
        badge: "HTTP 410 • SESI BERAKHIR",
        heading: "ROOM SUDAH KEDALUWARSA",
        desc:
          roomErrorMessage ??
          "Batas waktu room Duo ini sudah habis. Buat room baru untuk mulai sesi foto bareng lagi!",
      },
      full: {
        title: "ROOM_PENUH.EXE",
        badge: "HTTP 409 • MAKS 2 PESERTA",
        heading: "ROOM SUDAH PENUH (2/2)",
        desc:
          roomErrorMessage ??
          "Room Mode Duo hanya mendukung maksimal 2 peserta (Host & Tamu).",
      },
      closed: {
        title: "ROOM_DITUTUP.EXE",
        badge: "HTTP 409 • ROOM SELESAI",
        heading: "SESI ROOM SUDAH DITUTUP",
        desc:
          roomErrorMessage ??
          "Host telah mengakhiri atau menyelesaikan sesi room ini.",
      },
      error: {
        title: "GALAT_ROOM.EXE",
        badge: "KONEKSI TERGANGGU",
        heading: "GAGAL MEMBUKA ROOM DUO",
        desc:
          roomErrorMessage ??
          "Terjadi gangguan saat menyambungkan ke room. Coba muat ulang sebentar lagi.",
      },
    };

    const meta = errorMeta[roomErrorKind];

    return (
      <div className="flex min-h-dvh flex-col bg-surface text-on-surface">
        <Navbar
          variant="subpage"
          backLabel="← Pilih Frame"
          backHref="/create?mode=duo"
          hideFloatingIsland
        />
        <main className="mx-auto flex w-full max-w-xl flex-1 items-center px-4 py-10 sm:px-6">
          <PixelWindow
            title={meta.title}
            showCursor
            bodyClassName="bg-surface-elevated p-6 sm:p-8"
          >
            <div className="flex flex-col items-center gap-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center border-2 border-border-strong bg-error-container shadow-pixel-sm">
                <Image
                  src="/icons/pixel/alert.svg"
                  alt=""
                  width={32}
                  height={32}
                  aria-hidden="true"
                  className="h-8 w-8"
                />
              </div>
              <div className="space-y-2">
                <span className="inline-block border-2 border-error bg-error-container px-3 py-1 font-headline text-xs font-bold tracking-[0.06em] text-error">
                  {meta.badge}
                </span>
                <h1 className="font-headline text-xl font-bold text-on-surface sm:text-2xl">
                  {meta.heading}
                </h1>
                <p className="text-sm leading-relaxed text-on-surface-muted">
                  {meta.desc}
                </p>
              </div>
              <div className="flex w-full flex-col gap-3 sm:flex-row">
                {roomErrorKind === "error" ? (
                  <PixelButton
                    variant="primary"
                    fullWidth
                    onClick={() => void joinAndInitializeRoom()}
                  >
                    Coba Sambung Lagi
                  </PixelButton>
                ) : (
                  <PixelButton
                    href="/create?mode=duo"
                    variant="primary"
                    fullWidth
                    className="whitespace-nowrap"
                  >
                    Buat Room Baru →
                  </PixelButton>
                )}
                <PixelButton
                  href="/"
                  variant="secondary"
                  fullWidth
                  className="whitespace-nowrap"
                >
                  ← Ke Beranda
                </PixelButton>
              </div>
            </div>
          </PixelWindow>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-on-surface">
      <Navbar
        variant="subpage"
        hideBackLink
        hideFloatingIsland
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-3 pb-8 sm:px-6 sm:pt-4">
        {/* Header Bar Mode Duo: Role Badge, Kode Room + Salin, Timer 05:00 & Keluar */}
        <div className="mb-3 flex flex-col gap-2 sm:mb-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2">
            <span className="inline-flex min-h-[32px] items-center gap-2 border-2 border-border-strong bg-secondary px-3 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary shadow-pixel-sm sm:min-h-[36px] sm:py-1 sm:text-xs">
              <Image
                src="/icons/pixel/users-duo.svg"
                alt=""
                width={14}
                height={14}
                aria-hidden="true"
                className="h-3.5 w-3.5"
              />
              <span>MODE DUO • {isHost ? "HOST" : "TAMU"}</span>
            </span>

            <button
              type="button"
              onClick={() => void handleCopyRoomField("code")}
              title="Salin kode room"
              className="btn-arcade inline-flex min-h-11 cursor-pointer items-center gap-2 bg-surface-elevated px-3 py-1 font-mono text-xs font-bold text-primary shadow-pixel-sm"
            >
              <span>#{normalizedCode}</span>
              <Image
                src={
                  copiedField === "code"
                    ? "/icons/pixel/check.svg"
                    : "/icons/pixel/copy.svg"
                }
                alt=""
                width={13}
                height={13}
                aria-hidden="true"
                className="h-3.5 w-3.5"
              />
            </button>

            <span
              className={`inline-flex min-h-[32px] items-center border-2 border-border-strong px-2 py-1 font-mono text-xs font-bold sm:min-h-[36px] sm:py-1 sm:text-xs ${
                peerConnected
                  ? "bg-tertiary-container text-on-surface"
                  : "bg-surface-elevated text-on-surface-muted"
              }`}
            >
              {peerConnected ? "2/2 TERSAMBUNG" : "1/2 MENUNGGU"}
            </span>
          </div>

          <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-nowrap sm:justify-end sm:gap-3">
            <SessionTimer remainingSec={sessionRemainingSec} />
            <PixelButton
              variant="secondary"
              size="sm"
              onClick={handleRequestLeave}
              className="shrink-0"
            >
              ← Keluar Room
            </PixelButton>
          </div>
        </div>

        {/* Stepper Langkah 2 atau 3 */}
        <BoothStepper activeStep={activeStep} className="mb-3" />

        {/* Reconnecting / Offline Banner (Figma 13:1505) */}
        <OfflineBanner
          kind={activeBannerKind}
          reconnecting={reconnecting}
          onReconnect={() => void handleReconnect()}
          onDismiss={() => setDismissedLivekitNotice(true)}
        />

        {joiningRoom ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="border-2 border-border-strong bg-surface-elevated p-6 shadow-pixel-md">
                <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 border-2 border-border-subtle bg-surface-tinted p-6 text-center">
                  <span className="inline-flex items-center gap-2 border-2 border-border-strong bg-surface-elevated px-3 py-2 font-headline text-xs font-bold tracking-[0.06em] text-on-surface shadow-pixel-sm">
                    <span
                      aria-hidden="true"
                      className="animate-arcade-led inline-block h-2.5 w-2.5 border border-border-strong bg-tertiary"
                    />
                    <span>MENGHUBUNGKAN KE ROOM #{normalizedCode}...</span>
                  </span>
                  <p className="font-mono text-xs text-on-surface-muted">
                    Menyiapkan koneksi real-time &amp; slot kamera Duo
                  </p>
                </div>
              </div>
            </div>
            <div className="lg:col-span-5">
              <div className="flex h-80 flex-col items-center justify-center gap-2 border-2 border-border-strong bg-surface-elevated p-6 text-center shadow-pixel-md">
                <span className="font-headline text-xs font-bold tracking-[0.04em] text-on-surface-muted">
                  MEMUAT STRIP_DUO...
                </span>
              </div>
            </div>
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            {activeStep === 2 ? (
              <motion.div
                key="duo-step-2"
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: stepDirection * 18 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: stepDirection * -18 }
                }
                transition={{ duration: 0.24, ease: EASE_OUT }}
                className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
              >
                {/* Kolom Kiri (7 cols): Dual Viewfinder KAMERA_DUO.EXE */}
                <section
                  aria-label="Kamera Duo Real-time"
                  className="lg:col-span-7"
                >
                  <PixelWindow
                    title="KAMERA_DUO.EXE"
                    liveLed={isTakingPhoto}
                    rightSlot={
                      <span className="border-2 border-border-strong bg-surface-elevated px-2 py-1 font-mono text-xs font-bold text-on-surface">
                        POSE {Math.min(capturedCount + 1, totalPoses)}/{totalPoses}
                      </span>
                    }
                    bodyClassName="bg-surface-elevated p-3 sm:p-4"
                  >
                    <div className="space-y-3">
                      {/* Dual Split 50/50 Stage — dirapatkan di desktop agar shutter muat di 1280×800 */}
                      <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden border-2 border-border-strong bg-surface-tinted shadow-pixel-sm lg:max-w-[460px]">
                        <div className="relative grid h-full w-full grid-cols-2">
                          {/* Garis pemisah tengah selalu presisi di 50% meski posisi ditukar */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-0.5 -translate-x-1/2 bg-border-strong"
                          />
                          {/* Slot Kamera Lokal (Kamu) */}
                          <motion.div
                            layout={!prefersReducedMotion}
                            transition={SPRING_SNAPPY}
                            className={`relative h-full w-full overflow-hidden bg-on-surface ${
                              localIsLeft ? "order-1" : "order-2"
                            }`}
                          >
                            {isDemoCamera ? (
                              <canvas
                                ref={demoCanvasRef}
                                width={480}
                                height={720}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <video
                                ref={localVideoRef}
                                playsInline
                                muted
                                autoPlay
                                style={{
                                  transform: `${transforms.mirror ? "scaleX(-1) " : ""}scale(${transforms.scale})`,
                                }}
                                className="h-full w-full object-cover transition-transform duration-150"
                              />
                            )}

                            {!cameraReady ? (
                              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface/95 p-3 text-center">
                                <p className="font-headline text-xs font-bold text-on-surface sm:text-xs">
                                  KAMERA BELUM AKTIF
                                </p>
                                <PixelButton
                                  variant="primary"
                                  size="sm"
                                  onClick={() => setCameraModalOpen(true)}
                                >
                                  Aktifkan Kamera
                                </PixelButton>
                              </div>
                            ) : null}

                            <span
                              className={`absolute bottom-2 z-10 border-2 border-border-strong bg-secondary px-2 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary shadow-pixel-sm ${
                                localIsLeft ? "left-2" : "right-2"
                              }`}
                            >
                              {isHost ? "HOST (KAMU)" : "TAMU (KAMU)"}
                            </span>
                          </motion.div>

                          {/* Slot Kamera Teman (Peer) / Waiting Room Overlay */}
                          <motion.div
                            layout={!prefersReducedMotion}
                            transition={SPRING_SNAPPY}
                            className={`relative h-full w-full overflow-hidden bg-surface-tinted ${
                              localIsLeft ? "order-2" : "order-1"
                            }`}
                          >
                            {/* Elemen video teman selalu ter-mount agar LiveKit bisa langsung attach */}
                            <video
                              ref={remoteVideoRef}
                              playsInline
                              muted
                              autoPlay
                              style={{
                                transform: `${peerTransform.mirror ? "scaleX(-1) " : ""}scale(${peerTransform.scale})`,
                              }}
                              className={`h-full w-full object-cover transition-transform duration-150 ${
                                remoteVideoReady ? "opacity-100" : "opacity-0"
                              }`}
                            />

                            {!remoteVideoReady ? (
                              <div className="absolute inset-0">
                                {peerConnected ? (
                                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-tinted p-4 text-center">
                                    <span className="border-2 border-border-strong bg-tertiary-container px-3 py-1 font-headline text-xs font-bold text-on-surface">
                                      TEMAN SUDAH DI ROOM!
                                    </span>
                                    <p className="max-w-[200px] text-xs leading-relaxed text-on-surface-muted">
                                      {livekitState === "unavailable"
                                        ? "Menunggu konfigurasi LiveKit untuk stream video teman. Sinyal foto Realtime sudah terhubung."
                                        : "Menunggu teman menyalakan kameranya..."}
                                    </p>
                                  </div>
                                ) : (
                                  <DuoWaitingOverlay
                                    roomCode={normalizedCode}
                                    inviteUrl={inviteUrl}
                                    copiedField={copiedField}
                                    onCopyCode={() =>
                                      void handleCopyRoomField("code")
                                    }
                                    onCopyLink={() =>
                                      void handleCopyRoomField("link")
                                    }
                                  />
                                )}
                              </div>
                            ) : null}

                            {remoteVideoReady || peerConnected ? (
                              <span
                                className={`absolute bottom-2 z-10 border-2 border-border-strong bg-surface-elevated px-2 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-surface shadow-pixel-sm ${
                                  localIsLeft ? "right-2" : "left-2"
                                }`}
                              >
                                {isHost ? "TAMU" : "HOST"}
                              </span>
                            ) : null}
                          </motion.div>
                        </div>

                        {/* Overlay Countdown 5..1 + REC GIF + Shutter Flash */}
                        <CountdownOverlay
                          countdownValue={countdownValue}
                          shutterFlash={shutterFlash}
                          isRecordingClip={isRecordingClip}
                          activePoseNumber={Math.min(
                            currentPoseIndex + 1,
                            totalPoses,
                          )}
                          totalPoses={totalPoses}
                        />
                      </div>

                      {/* Toolbar Kontrol Mode Duo */}
                      <DuoControlsBar
                        role={role}
                        transforms={transforms}
                        captureStatus={captureStatus}
                        capturedCount={capturedCount}
                        totalPoses={totalPoses}
                        lastCapturedPoseIndex={lastCapturedPoseIndex}
                        cameraCount={cameraDevices.length}
                        isDemoCamera={isDemoCamera}
                        peerConnected={peerConnected}
                        onToggleMirror={handleToggleMirror}
                        onScaleChange={handleScaleChange}
                        onSwitchCamera={handleSwitchCamera}
                        onSwapPositions={handleSwapPositions}
                        onStartCapture={handleStartCapture}
                        onRetakeLastPose={handleRetakeLastPose}
                        onContinueToBackground={() =>
                          void proceedToBackgroundStep(false)
                        }
                      />
                    </div>
                  </PixelWindow>
                </section>

                {/* Kolom Kanan (5 cols): Strip Progress Panel (Host) / Status Sinkron (Tamu) */}
                <section
                  aria-label="Progres strip foto Duo"
                  className="lg:col-span-5"
                >
                  {isHost ? (
                    <StripProgressPanel
                      gridCols={gridCols}
                      gridRows={gridRows}
                      frameStyle={frameStyle}
                      thumbnailUrls={thumbnailUrls}
                      activePoseIndex={currentPoseIndex}
                      retakeablePoseIndex={lastCapturedPoseIndex}
                      isCapturing={isTakingPhoto}
                      modeLabel={`DUOSNAP DUO • #${normalizedCode}`}
                      onRetakeLastPose={handleRetakeLastPose}
                      onContinueToBackground={() =>
                        void proceedToBackgroundStep(false)
                      }
                    />
                  ) : (
                    <PixelWindow
                      title="STRIP_DUO"
                      chrome="panel"
                      liveLed={isTakingPhoto}
                      rightSlot={
                        <span className="border-2 border-border-strong bg-secondary px-2 py-1 font-mono text-xs font-bold text-on-secondary">
                          {guestCapturedCount}/{totalPoses}
                        </span>
                      }
                      bodyClassName="bg-surface-elevated p-6"
                    >
                      <div className="space-y-4">
                        <div className="border-b-2 border-dashed border-border-subtle pb-3">
                          <p className="font-headline text-xs font-bold text-on-surface">
                            {frameMeta.name.toUpperCase()} ({gridCols}×{gridRows})
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-on-surface-muted">
                            Kamu bergabung sebagai <strong>Tamu</strong>. Atur
                            mirror &amp; zoom kameramu, lalu berpose bareng Host
                            saat hitung mundur 5 detik berjalan!
                          </p>
                        </div>

                        <div
                          className="grid gap-2"
                          style={{
                            gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
                          }}
                        >
                          {Array.from({ length: totalPoses }, (_, idx) => {
                            const done = idx < guestCapturedCount;
                            const active =
                              idx === currentPoseIndex && isTakingPhoto;
                            return (
                              <div
                                key={idx}
                                className={`flex aspect-[4/3] items-center justify-center border-2 font-headline text-xs font-bold ${
                                  done
                                    ? "border-border-strong bg-tertiary-container text-on-surface"
                                    : active
                                      ? "border-primary bg-secondary text-on-secondary"
                                      : "border-border-strong bg-surface text-on-surface-muted"
                                }`}
                              >
                                {done
                                  ? `✓ POSE #${idx + 1}`
                                  : active
                                    ? "BERSIAP!"
                                    : `POSE #${idx + 1}`}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </PixelWindow>
                  )}
                </section>
              </motion.div>
            ) : (
              /* Langkah 3: Host Memilih Latar & Filter | Tamu Melihat Status Sinkron */
              <motion.div
                key="duo-step-3"
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: stepDirection * 18 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: stepDirection * -18 }
                }
                transition={{ duration: 0.24, ease: EASE_OUT }}
              >
                {isHost ? (
                  <BackgroundPicker
                    gridCols={gridCols}
                    gridRows={gridRows}
                    frameStyle={frameStyle}
                    bgType={bgType}
                    bgValue={bgValue}
                    filter={filter}
                    poses={currentPoses}
                    hasTransparency={hasTransparency}
                    isProcessing={captureStatus === "processing"}
                    onSelectBackground={handleSelectBackground}
                    onSelectFilter={handleSelectFilter}
                    onRetryBgRemoval={
                      !isDemoCamera
                        ? () => void proceedToBackgroundStep(true)
                        : undefined
                    }
                    onBackToRetake={handleRetakeAll}
                    onSaveAndProcess={() => void handleSaveAndProcess()}
                  />
                ) : (
                  <div className="mx-auto max-w-xl py-4">
                    <PixelWindow
                      title="ATUR_LATAR_DUO.EXE"
                      showCursor
                      bodyClassName="bg-surface-elevated p-6 sm:p-8"
                    >
                      <div className="flex flex-col items-center gap-4 text-center">
                        <span className="border-2 border-border-strong bg-secondary px-3 py-1 font-headline text-xs font-bold tracking-[0.06em] text-on-secondary shadow-pixel-sm">
                          LANGKAH 3 • SINKRONISASI HOST
                        </span>
                        <h2 className="font-headline text-lg font-bold text-on-surface sm:text-xl">
                          HOST SEDANG MEMILIH LATAR &amp; FILTER
                        </h2>
                        <p className="max-w-md text-sm leading-relaxed text-on-surface-muted">
                          Semua pose Duo sudah terekam! Tunggu sebentar sementara
                          Host memilih latar gabungan dan memproses Strip PNG +
                          Dual-GIF. Kamu akan diarahkan otomatis ke halaman hasil.
                        </p>

                        <div className="grid w-full grid-cols-1 gap-3 border-2 border-border-strong bg-surface p-4 text-left sm:grid-cols-3">
                          <div>
                            <p className="font-mono text-xs text-on-surface-muted">
                              BINGKAI
                            </p>
                            <p className="font-headline text-xs font-bold text-on-surface">
                              {frameMeta.name}
                            </p>
                          </div>
                          <div>
                            <p className="font-mono text-xs text-on-surface-muted">
                              LATAR AKTIF
                            </p>
                            <p className="font-headline text-xs font-bold text-primary">
                              {activeBgLabel}
                            </p>
                          </div>
                          <div>
                            <p className="font-mono text-xs text-on-surface-muted">
                              FILTER WARNA
                            </p>
                            <p className="font-headline text-xs font-bold text-on-surface">
                              {activeFilterLabel}
                            </p>
                          </div>
                        </div>
                      </div>
                    </PixelWindow>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {/* Modals Studio (Pakai Ulang 100% dari Batch 3) */}
      <CameraPermissionModal
        open={cameraModalOpen}
        mode={cameraModalMode}
        errorMessage={cameraError}
        studioLabel="PERSIAPAN RUANG DUO"
        onRequestCamera={() => void connectCameraAndLiveKit()}
        onUseDemoCamera={handleUseDemoCamera}
        onClose={() => setCameraModalOpen(false)}
      />

      <ExitConfirmModal
        open={exitModalOpen}
        capturedCount={capturedCount}
        onCancel={() => setExitModalOpen(false)}
        onConfirmExit={handleConfirmExit}
      />

      <BgRemovalProgressModal
        open={bgModalOpen}
        gridCols={gridCols}
        gridRows={gridRows}
        thumbnailUrls={thumbnailUrls}
        cleanedPoseIndices={bgCleanedIndices}
        activePoseIndex={bgActivePoseIdx}
        percent={bgProgressPercent}
        statusText={bgProgressText}
        onSkip={handleSkipBgRemoval}
      />

      <RenderProgressModal
        open={renderModalOpen}
        stage={renderStage}
        percent={renderPercent}
        stageLabel={renderStageLabel}
        errorMessage={renderError}
        localExport={localExport}
        onRetryUpload={handleRetryUpload}
        onClose={() => setRenderModalOpen(false)}
      />

      <Footer />
    </div>
  );
}
