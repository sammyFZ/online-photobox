"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoothStepper } from "@/components/ui/BoothStepper";
import { Footer } from "@/components/ui/Footer";
import { Navbar } from "@/components/ui/Navbar";
import { PixelWindow } from "@/components/ui/PixelWindow";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import type {
  CompleteSessionResponseData,
  InitSessionResponseData,
} from "@/lib/api/types";
import {
  composeFinalStripPngBlob,
  composeHighlightGifFrames,
  composeLiveStripGifFrames,
} from "@/lib/canvas/compositor";
import {
  cutoutStore,
  type CapturedPoseMemory,
} from "@/lib/canvas/cutout-store";
import {
  getFrameStyleById,
  isFrameStyleId,
} from "@/lib/canvas/frame-styles";
import {
  CLIP_FRAME_HEIGHT,
  CLIP_FRAME_WIDTH,
  GIF_FRAME_DELAY_MS,
  getGifSamplingConfig,
} from "@/lib/canvas/gif-duration";
import {
  computeGridLayout,
  isValidGridDimensions,
  type GridCols,
  type GridRows,
} from "@/lib/canvas/grid-layout";
import { GifWorkerClient } from "@/lib/canvas/gif-worker-client";
import { processClipCutoutsBatch } from "@/lib/mediapipe/clip-batch";
import {
  disposeSelfieSegmenter,
  drawTransformedSource,
} from "@/lib/mediapipe/segmenter";
import {
  abortHdRemovalWorker,
  removeBackgroundHdFromBitmap,
} from "@/lib/mediapipe/hd-remover";
import { EASE_OUT } from "@/lib/motion/presets";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getOrCreateGuestToken } from "@/stores/guest-token";
import { useBoothStore } from "@/stores/useBoothStore";
import { BackgroundPicker } from "./BackgroundPicker";
import { CameraControls } from "./CameraControls";
import { CountdownOverlay } from "./CountdownOverlay";
import { SessionTimer } from "./SessionTimer";
import { StripProgressPanel } from "./StripProgressPanel";
import {
  BgRemovalProgressModal,
  CameraPermissionModal,
  ExitConfirmModal,
  RenderProgressModal,
  type CameraPermissionMode,
  type LocalExportResult,
  type RenderStage,
} from "./StudioModals";

function releaseCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

const SESSION_DURATION_SEC = 300;
const COUNTDOWN_SECONDS = 5;

function parseGridParam(raw: string | null): { cols: GridCols; rows: GridRows } | null {
  if (!raw) return null;
  const match = /^(\d+)x(\d+)$/i.exec(raw.trim());
  if (!match) return null;
  const cols = Number(match[1]);
  const rows = Number(match[2]);
  if (!isValidGridDimensions(cols, rows)) return null;
  return { cols: cols as GridCols, rows: rows as GridRows };
}

/**
 * Menggambar latar papan catur transparansi halus di viewfinder saat AI Hapus Latar aktif.
 */
function drawTransparencyChecker(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const tile = 16;
  for (let y = 0; y < height; y += tile) {
    for (let x = 0; x < width; x += tile) {
      const isEven = (Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 0;
      ctx.fillStyle = isEven ? "#FFF5F8" : "#FFE4EE";
      ctx.fillRect(x, y, tile, tile);
    }
  }
}

/**
 * Merender karakter maskot 16-bit animatif pada kanvas transparan RGBA (Mode Demo Kamera)
 * agar seluruh alur foto, transparansi AI latar, dan Dual-GIF bisa diuji penuh tanpa webcam.
 */
function drawDemoCharacterCutout(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeMs: number,
  options: {
    mirror: boolean;
    scale: number;
    bgRemovalEnabled: boolean;
    poseVariant: number;
  },
): void {
  ctx.clearRect(0, 0, width, height);

  // Jika Hapus BG dimatikan, isi ruangan kamar pastel di belakang karakter
  if (!options.bgRemovalEnabled) {
    ctx.fillStyle = "#E8D4DF";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#D4B8C8";
    ctx.fillRect(0, Math.round(height * 0.72), width, Math.round(height * 0.28));
  }

  const bob = Math.sin(timeMs / 280) * 6;
  const wave = Math.sin(timeMs / 210) * 14;

  ctx.save();
  ctx.translate(width / 2, height * 0.56 + bob);
  if (options.mirror) {
    ctx.scale(-1, 1);
  }
  const s = (Math.min(width, height) / 360) * options.scale;
  ctx.scale(s, s);

  // Bahu & baju arcade pink
  ctx.fillStyle = "#D41E6C";
  ctx.fillRect(-76, 48, 152, 118);
  ctx.strokeStyle = "#2A121F";
  ctx.lineWidth = 6;
  ctx.strokeRect(-76, 48, 152, 118);

  // Kerah kuning butter
  ctx.fillStyle = "#FFE066";
  ctx.fillRect(-32, 48, 64, 20);
  ctx.strokeRect(-32, 48, 64, 20);

  // Lengan kanan melambai sesuai waktu & pose
  ctx.save();
  ctx.translate(76, 72);
  ctx.rotate(((options.poseVariant % 2 === 0 ? -24 : -42) + wave) * (Math.PI / 180));
  ctx.fillStyle = "#FF9EC4";
  ctx.fillRect(-8, -56, 26, 68);
  ctx.strokeRect(-8, -56, 26, 68);
  ctx.restore();

  // Leher
  ctx.fillStyle = "#FFE4C9";
  ctx.fillRect(-20, 26, 40, 26);
  ctx.strokeRect(-20, 26, 40, 26);

  // Kepala kotak retro 16-bit
  ctx.fillStyle = "#FFE4C9";
  ctx.fillRect(-62, -78, 124, 108);
  ctx.strokeRect(-62, -78, 124, 108);

  // Rambut berry gelap
  ctx.fillStyle = "#2A121F";
  ctx.fillRect(-68, -96, 136, 36);
  ctx.fillRect(-68, -60, 18, 44);
  ctx.fillRect(50, -60, 18, 44);

  // Pipi merona sakura
  ctx.fillStyle = "#FF9EC4";
  ctx.fillRect(-46, -12, 18, 12);
  ctx.fillRect(28, -12, 18, 12);

  // Mata (berkedip periodik)
  const isBlink = Math.floor(timeMs / 2400) % 4 === 0 && (timeMs % 2400) < 140;
  ctx.fillStyle = "#2A121F";
  if (isBlink) {
    ctx.fillRect(-34, -32, 18, 5);
    ctx.fillRect(16, -32, 18, 5);
  } else {
    ctx.fillRect(-32, -40, 14, 18);
    ctx.fillRect(18, -40, 14, 18);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(-28, -36, 5, 5);
    ctx.fillRect(22, -36, 5, 5);
  }

  // Ekspresi mulut berganti per pose
  ctx.fillStyle = "#2A121F";
  if (options.poseVariant % 3 === 1) {
    // Senyum lebar 'D'
    ctx.fillRect(-18, -2, 36, 16);
    ctx.fillStyle = "#FF9EC4";
    ctx.fillRect(-12, 4, 24, 8);
  } else if (options.poseVariant % 3 === 2) {
    // Ekspresi 'O' kaget lucu
    ctx.fillRect(-10, -2, 20, 18);
  } else {
    // Senyum 16-bit
    ctx.fillRect(-18, 4, 36, 6);
    ctx.fillRect(-24, -2, 6, 6);
    ctx.fillRect(18, -2, 6, 6);
  }

  // Kacamata / aksen bintang pada pose genap
  if (options.poseVariant % 2 === 1) {
    ctx.fillStyle = "#FFE066";
    ctx.fillRect(46, -108, 16, 16);
    ctx.strokeRect(46, -108, 16, 16);
  }

  ctx.restore();
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

interface PendingRenderedArtifacts {
  stripBlob: Blob;
  highlightBlob: Blob;
  liveStripBlob: Blob;
  highlightDurationMs: number;
  liveStripDurationMs: number;
}

/**
 * Komponen utama Studio Solo (Langkah 2 Sesi Foto -> Langkah 3 Atur Latar -> Upload Pipeline).
 */
export function SoloStudioClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  // State UI serializable dari Zustand
  const step = useBoothStore((state) => state.step);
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

  // Local UI & hardware states (non-Zustand)
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [cameraReady, setCameraReady] = useState(false);
  const [isDemoCamera, setIsDemoCamera] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraModalMode, setCameraModalMode] =
    useState<CameraPermissionMode>("prompt");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceIndex, setActiveDeviceIndex] = useState(0);

  // Batch AI HD removal cut-scene (Langkah 2 -> Langkah 3)
  const [bgModalOpen, setBgModalOpen] = useState(false);
  const [bgActivePoseIdx, setBgActivePoseIdx] = useState(0);
  const [bgCleanedIndices, setBgCleanedIndices] = useState<number[]>([]);
  const [bgProgressPercent, setBgProgressPercent] = useState(0);
  const [bgProgressText, setBgProgressText] = useState(
    "Menyiapkan AI Scanner...",
  );

  // Countdown & capture HUD states
  const [countdownValue, setCountdownValue] = useState<number | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  /** Indeks pose terakhir (0-based) yang masih boleh diulang sebelum lanjut ke pose berikutnya */
  const [lastCapturedPoseIndex, setLastCapturedPoseIndex] = useState<
    number | null
  >(null);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<number, string>>(
    {},
  );
  const [posesRevision, setPosesRevision] = useState(0);

  // Modals & Processing
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [renderModalOpen, setRenderModalOpen] = useState(false);
  const [renderStage, setRenderStage] = useState<RenderStage>("idle");
  const [renderPercent, setRenderPercent] = useState(0);
  const [renderStageLabel, setRenderStageLabel] = useState(
    "Menyiapkan komposisi...",
  );
  const [renderError, setRenderError] = useState<string | null>(null);
  const [localExport, setLocalExport] = useState<LocalExportResult | null>(null);

  // Refs untuk media hardware & cleanup
  const videoRef = useRef<HTMLVideoElement>(null);
  const viewfinderCanvasRef = useRef<HTMLCanvasElement>(null);
  const cutoutBufferCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const captureCancelledRef = useRef(false);
  const transformsRef = useRef(transforms);
  const thumbnailUrlsRef = useRef<Record<number, string>>({});
  const localExportRef = useRef<LocalExportResult | null>(null);
  const pendingArtifactsRef = useRef<PendingRenderedArtifacts | null>(null);
  const gifWorkerRef = useRef<GifWorkerClient | null>(null);
  const activePoseRef = useRef(currentPoseIndex);
  const bgSkipRef = useRef(false);
  const sessionGenerationRef = useRef(0);
  const isMountedRef = useRef(true);
  const cameraStartGenRef = useRef(0);

  useEffect(() => {
    transformsRef.current = transforms;
  }, [transforms]);

  useEffect(() => {
    activePoseRef.current = currentPoseIndex;
  }, [currentPoseIndex]);

  const setPoseThumbnailUrl = useCallback((poseIdx: number, nextUrl: string | null) => {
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
  }, []);

  const totalPoses = gridCols * gridRows;
  const capturedCount = Object.keys(thumbnailUrls).length;
  const frameMeta = getFrameStyleById(frameStyle);
  const activeStep: 2 | 3 = step === 3 ? 3 : 2;
  const isTakingPhoto =
    captureStatus === "countdown" || captureStatus === "capturing";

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

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const cleanupAllStudioResources = useCallback(() => {
    captureCancelledRef.current = true;
    bgSkipRef.current = true;
    sessionGenerationRef.current += 1;
    cameraStartGenRef.current += 1;
    abortHdRemovalWorker();
    disposeSelfieSegmenter();
    setBgModalOpen(false);
    setLastCapturedPoseIndex(null);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    releaseCanvas(cutoutBufferCanvasRef.current);
    cutoutBufferCanvasRef.current = null;
    stopCameraStream();
    revokeAllThumbnails();
    revokeLocalExport();
    cutoutStore.clearAll();
    pendingArtifactsRef.current = null;
    if (gifWorkerRef.current) {
      gifWorkerRef.current.terminate();
      gifWorkerRef.current = null;
    }
  }, [revokeAllThumbnails, revokeLocalExport, stopCameraStream]);

  // 1. Inisialisasi studio dari query params (?grid=2x2&frame=classic-pink)
  useEffect(() => {
    isMountedRef.current = true;
    setMode("solo");
    setRoom(null, "host");
    setStep(2);
    setSessionRemainingSec(SESSION_DURATION_SEC);
    setCaptureStatus("idle");
    setCurrentPoseIndex(0);
    setProcessingProgress(0);
    cutoutStore.clearAll();

    const parsedGrid = parseGridParam(searchParams.get("grid"));
    if (parsedGrid) {
      setGrid(parsedGrid.cols, parsedGrid.rows);
    }

    const frameParam = searchParams.get("frame");
    if (frameParam && isFrameStyleId(frameParam)) {
      setFrameStyle(frameParam);
    }

    return () => {
      isMountedRef.current = false;
      cleanupAllStudioResources();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Mulai kamera perangkat (atau buka IZIN_KAMERA.EXE bila ditolak/tidak ada webcam)
  const startCamera = useCallback(
    async (deviceId?: string) => {
      cameraStartGenRef.current += 1;
      const myCameraGen = cameraStartGenRef.current;
      stopCameraStream();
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

        // Cegah kebocoran MediaStream jika komponen sudah unmount atau ada startCamera baru
        if (!isMountedRef.current || myCameraGen !== cameraStartGenRef.current) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        if (!isMountedRef.current || myCameraGen !== cameraStartGenRef.current) {
          return;
        }

        setCameraReady(true);
        setCameraModalOpen(false);

        // Deteksi daftar kamera untuk tombol Ganti Kamera (depan/belakang)
        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          if (!isMountedRef.current || myCameraGen !== cameraStartGenRef.current) {
            return;
          }
          const videoInputs = allDevices.filter((d) => d.kind === "videoinput");
          setCameraDevices(videoInputs);
        } catch {
          // Abaikan jika browser membatasi enumerateDevices
        }
      } catch (error) {
        if (!isMountedRef.current || myCameraGen !== cameraStartGenRef.current) {
          return;
        }
        const message =
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Izin kamera ditolak oleh browser. Aktifkan izin kamera agar bisa mulai sesi foto."
            : error instanceof DOMException && error.name === "NotFoundError"
              ? "Tidak ditemukan perangkat kamera di laptop/HP ini. Kamu tetap bisa mencoba lewat Mode Demo Kamera!"
              : "Kamera belum bisa diakses saat ini. Pastikan tidak dipakai aplikasi lain.";
        setCameraError(message);
        setCameraModalMode("denied");
        setCameraModalOpen(true);
      }
    },
    [stopCameraStream],
  );

  // Pre-Permission Gate (Opsi A): cek status izin kamera tanpa langsung menembak dialog browser
  useEffect(() => {
    let active = true;

    async function checkCameraPermissionBeforePrompt() {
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
            void startCamera();
            return;
          }
          if (status.state === "denied") {
            setCameraError(
              "Izin kamera saat ini diblokir di browser ini. Ikuti langkah di bawah untuk mengaktifkannya kembali.",
            );
            setCameraModalMode("denied");
            setCameraModalOpen(true);
            return;
          }
        } catch {
          // Beberapa browser (mis. Safari) tidak mendukung permissions.query("camera")
        }
      }

      if (active) {
        setCameraModalMode("prompt");
        setCameraModalOpen(true);
      }
    }

    void checkCameraPermissionBeforePrompt();
    return () => {
      active = false;
    };
  }, [startCamera]);

  // 3. Session Limit Timer 05:00 (300 detik) — jeda saat sedang render/upload agar tidak memutus simpan hasil
  useEffect(() => {
    if (activeStep !== 2 && activeStep !== 3) return;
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
        cleanupAllStudioResources();
        toast({
          variant: "warning",
          title: "WAKTU SESI 5 MENIT HABIS",
          description:
            "Sesi otomatis ditutup demi menjaga privasi & memori. Mulai sesi baru kapan saja!",
        });
        router.push("/create?mode=solo");
        return;
      }
      setSessionRemainingSec(currentSec - 1);
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [
    activeStep,
    cleanupAllStudioResources,
    renderModalOpen,
    renderStage,
    router,
    setSessionRemainingSec,
    toast,
  ]);

  // 4a. Pasang ulang MediaStream ke <video> native setiap kembali ke Langkah 2
  useEffect(() => {
    if (activeStep !== 2 || isDemoCamera || !cameraReady) return;
    const videoEl = videoRef.current;
    const stream = streamRef.current;
    if (!videoEl || !stream) return;

    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }
    void videoEl.play().catch(() => {});
  }, [activeStep, cameraReady, isDemoCamera]);

  // 4b. Loop animasi khusus Mode Demo Kamera (kamera asli berjalan native 60fps tanpa canvas!)
  useEffect(() => {
    if (activeStep !== 2 || !isDemoCamera) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    if (!cutoutBufferCanvasRef.current) {
      const off = document.createElement("canvas");
      off.width = 960;
      off.height = 720;
      cutoutBufferCanvasRef.current = off;
    }

    let lastRenderTs = 0;
    const targetFrameIntervalMs = 50; // ~20 fps untuk karakter demo 16-bit

    const renderLoop = (now: number) => {
      rafRef.current = requestAnimationFrame(renderLoop);
      if (now - lastRenderTs < targetFrameIntervalMs) return;
      lastRenderTs = now;

      const viewCanvas = viewfinderCanvasRef.current;
      const cutoutCanvas = cutoutBufferCanvasRef.current;
      if (!viewCanvas || !cutoutCanvas) return;

      const viewCtx = viewCanvas.getContext("2d");
      if (!viewCtx) return;

      const t = transformsRef.current;
      const cCtx = cutoutCanvas.getContext("2d");
      if (cCtx) {
        drawDemoCharacterCutout(
          cCtx,
          cutoutCanvas.width,
          cutoutCanvas.height,
          now,
          {
            mirror: t.mirror,
            scale: t.scale,
            bgRemovalEnabled: t.bgRemovalEnabled,
            poseVariant: activePoseRef.current,
          },
        );
      }

      viewCtx.clearRect(0, 0, viewCanvas.width, viewCanvas.height);
      if (t.bgRemovalEnabled) {
        drawTransparencyChecker(viewCtx, viewCanvas.width, viewCanvas.height);
      } else {
        viewCtx.fillStyle = "#2A121F";
        viewCtx.fillRect(0, 0, viewCanvas.width, viewCanvas.height);
      }
      viewCtx.drawImage(
        cutoutCanvas,
        0,
        0,
        viewCanvas.width,
        viewCanvas.height,
      );
    };

    rafRef.current = requestAnimationFrame(renderLoop);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [activeStep, isDemoCamera]);

  // Helper: menangkap 1 frame instan dari video asli (tanpa AI) atau demo karakter
  const captureCutoutBitmap = useCallback(
    async (
      width: number,
      height: number,
      poseVariant: number,
    ): Promise<{ bitmap: ImageBitmap; hasTransparency: boolean }> => {
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = width;
      tempCanvas.height = height;
      const t = transformsRef.current;
      let hasTransparency = false;

      try {
        if (isDemoCamera) {
          const ctx = tempCanvas.getContext("2d");
          if (ctx) {
            drawDemoCharacterCutout(ctx, width, height, performance.now(), {
              mirror: t.mirror,
              scale: t.scale,
              bgRemovalEnabled: t.bgRemovalEnabled,
              poseVariant,
            });
          }
          hasTransparency = t.bgRemovalEnabled;
        } else if (videoRef.current) {
          const ctx = tempCanvas.getContext("2d");
          if (ctx) {
            drawTransformedSource(ctx, videoRef.current, width, height, t);
          }
          hasTransparency = false;
        }

        const bitmap = await createImageBitmap(tempCanvas);
        return { bitmap, hasTransparency };
      } finally {
        releaseCanvas(tempCanvas);
      }
    },
    [isDemoCamera],
  );

  // Helper: membuat ObjectURL thumbnail kecil untuk STRIP_KAMU.EXE
  const createPoseThumbnailUrl = useCallback(
    async (bitmap: ImageBitmap): Promise<string> => {
      const thumbCanvas = document.createElement("canvas");
      thumbCanvas.width = 320;
      thumbCanvas.height = 240;
      try {
        const ctx = thumbCanvas.getContext("2d");
        if (ctx) {
          drawTransparencyChecker(ctx, 320, 240);
          ctx.drawImage(bitmap, 0, 0, 320, 240);
        }
        const blob = await new Promise<Blob | null>((resolve) =>
          thumbCanvas.toBlob(resolve, "image/png"),
        );
        if (!blob) return "";
        return URL.createObjectURL(blob);
      } finally {
        releaseCanvas(thumbCanvas);
      }
    },
    [],
  );

  // 5a. Transisi Langkah 2 -> Langkah 3 dengan Cut-Scene Scanner Web Worker (isnet_fp16 HD + MediaPipe GIF batch)
  const proceedToBackgroundStep = useCallback(
    async (forceRun = false) => {
      if (isDemoCamera || (!forceRun && cutoutStore.areAllPosesTransparent(totalPoses))) {
        setStepDirection(1);
        setStep(3);
        return;
      }

      const layout = computeGridLayout(gridCols, gridRows);
      const generation = sessionGenerationRef.current;
      bgSkipRef.current = false;

      // Jeda preview video selama AI bekerja agar resource fokus di Web Worker
      videoRef.current?.pause();

      const alreadyClean: number[] = [];
      for (let i = 0; i < totalPoses; i += 1) {
        if (cutoutStore.getPose(i)?.hasTransparency) {
          alreadyClean.push(i);
        }
      }

      setBgCleanedIndices(alreadyClean);
      setBgActivePoseIdx(0);
      setBgProgressPercent(Math.max(4, Math.round((alreadyClean.length / totalPoses) * 100)));
      setBgProgressText("Memulai pemindai AI HD...");
      setBgModalOpen(true);

      let completedAll = false;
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

          // Smooth asymptotic progress (0..82% untuk foto HD, 82..99% untuk batch klip Dual-GIF)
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
          completedAll = true;
          setBgActivePoseIdx(totalPoses);
          setBgProgressPercent(100);
          setBgProgressText("Semua latar bersih! Menuju Atur Latar...");
          await waitMs(480);
        }
      } finally {
        if (progressTimerId !== null) {
          window.clearInterval(progressTimerId);
        }
        // Bebaskan memori Web Worker ONNX & MediaPipe segera setelah selesai agar Langkah 3 enteng
        abortHdRemovalWorker();
        disposeSelfieSegmenter();
        if (generation === sessionGenerationRef.current && !bgSkipRef.current) {
          setBgModalOpen(false);
          setCaptureStatus("review");
          setStepDirection(1);
          setStep(3);
          if (!completedAll && !cutoutStore.hasAnyTransparency()) {
            void videoRef.current?.play().catch(() => {});
          }
        }
      }
    },
    [
      createPoseThumbnailUrl,
      gridCols,
      gridRows,
      isDemoCamera,
      setCaptureStatus,
      setPoseThumbnailUrl,
      setStep,
      totalPoses,
    ],
  );

  // Skip instan (< 10ms): langsung hentikan Web Worker & MediaPipe lalu pindah ke Langkah 3
  function handleSkipBgRemoval() {
    bgSkipRef.current = true;
    abortHdRemovalWorker();
    disposeSelfieSegmenter();
    setBgModalOpen(false);
    setCaptureStatus("review");
    setStepDirection(1);
    setStep(3);
  }

  // 5b. Rekam 1 Pose saja per klik (Countdown 5s + Clip Sampling 10fps + Shutter Flash)
  const captureSinglePose = useCallback(
    async (poseIdx: number) => {
      if (!cameraReady && !isDemoCamera) {
        setCameraModalOpen(true);
        return;
      }

      const layout = computeGridLayout(gridCols, gridRows);
      const gifConfig = getGifSamplingConfig(layout.poseCount);

      captureCancelledRef.current = false;
      setCaptureStatus("countdown");
      setCurrentPoseIndex(poseIdx);

      const clipFrames: ImageBitmap[] = [];
      let clipTransparency = false;
      let clipTimerId: number | null = null;
      let samplingClosed = false;

      const captureOneClipFrame = () => {
        if (
          samplingClosed ||
          captureCancelledRef.current ||
          clipFrames.length >= gifConfig.framesPerPose
        ) {
          return;
        }
        void captureCutoutBitmap(
          CLIP_FRAME_WIDTH,
          CLIP_FRAME_HEIGHT,
          poseIdx,
        )
          .then(({ bitmap, hasTransparency }) => {
            if (
              samplingClosed ||
              captureCancelledRef.current ||
              clipFrames.length >= gifConfig.framesPerPose
            ) {
              bitmap.close();
              return;
            }
            clipFrames.push(bitmap);
            if (hasTransparency) clipTransparency = true;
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
        captureOneClipFrame();
        clipTimerId = window.setInterval(captureOneClipFrame, GIF_FRAME_DELAY_MS);
      }, clipStartDelayMs);

      // Countdown 5 -> 1 (1000ms per detik)
      for (let sec = COUNTDOWN_SECONDS; sec >= 1; sec -= 1) {
        if (captureCancelledRef.current) break;
        setCountdownValue(sec);
        await waitMs(1000);
      }

      // Tutup gerbang sampling sebelum jepret statis agar nol orphan ImageBitmap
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

      // t = 0: Jepret Static Cutout Resolusi Slot instan + Shutter Flash!
      setCaptureStatus("capturing");
      setShutterFlash(true);
      window.setTimeout(() => setShutterFlash(false), 240);

      const staticResult = await captureCutoutBitmap(
        layout.slotWidth,
        layout.slotHeight,
        poseIdx,
      );

      if (captureCancelledRef.current) {
        staticResult.bitmap.close();
        for (const bmp of clipFrames) bmp.close();
        clipFrames.length = 0;
        setCaptureStatus("idle");
        return;
      }

      // Pastikan minimal ada 1 clip frame jika interval belum sempat mengisi penuh
      if (clipFrames.length === 0) {
        const fallbackClip = await captureCutoutBitmap(
          CLIP_FRAME_WIDTH,
          CLIP_FRAME_HEIGHT,
          poseIdx,
        );
        if (captureCancelledRef.current) {
          fallbackClip.bitmap.close();
          staticResult.bitmap.close();
          setCaptureStatus("idle");
          return;
        }
        clipFrames.push(fallbackClip.bitmap);
      }

      const poseMemory: CapturedPoseMemory = {
        poseIndex: poseIdx,
        staticCutout: staticResult.bitmap,
        clipCutouts: clipFrames,
        hasTransparency: staticResult.hasTransparency || clipTransparency,
        capturedAt: Date.now(),
      };

      // Otomatis memanggil .close() pada seluruh bitmap lama bila poseIdx pernah terisi
      cutoutStore.setPose(poseMemory);
      pendingArtifactsRef.current = null;

      const thumbUrl = await createPoseThumbnailUrl(staticResult.bitmap);
      if (captureCancelledRef.current) {
        if (thumbUrl) URL.revokeObjectURL(thumbUrl);
        setCaptureStatus("idle");
        return;
      }

      setPoseThumbnailUrl(poseIdx, thumbUrl || null);
      setLastCapturedPoseIndex(poseIdx);
      setPosesRevision((rev) => rev + 1);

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
      captureCutoutBitmap,
      createPoseThumbnailUrl,
      gridCols,
      gridRows,
      isDemoCamera,
      setCaptureStatus,
      setCurrentPoseIndex,
      setPoseThumbnailUrl,
      totalPoses,
    ],
  );

  // Tombol Capture: hanya mengambil 1 slot kosong berikutnya & mengunci pose sebelumnya
  function handleStartCapture() {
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
        description: `Melanjutkan ke Pose #${nextIdx + 1}. Pose sebelumnya tidak dapat diubah atau diulang lagi.`,
      });
      setLastCapturedPoseIndex(null);
    }

    void captureSinglePose(nextIdx);
  }

  // Tombol Ulangi: hanya mengulang pose terakhir & langsung membebaskan memori foto + GIF lamanya
  function handleRetakeLastPose() {
    if (lastCapturedPoseIndex === null) return;
    if (captureStatus === "countdown" || captureStatus === "capturing") return;

    const targetIdx = lastCapturedPoseIndex;
    cutoutStore.clearPose(targetIdx); // .close() staticCutout & seluruh clipCutouts GIF lama!
    pendingArtifactsRef.current = null;
    setPoseThumbnailUrl(targetIdx, null);
    setLastCapturedPoseIndex(null);
    setPosesRevision((rev) => rev + 1);
    void captureSinglePose(targetIdx);
  }

  function handleRetakeAll() {
    captureCancelledRef.current = true;
    bgSkipRef.current = true;
    sessionGenerationRef.current += 1;
    abortHdRemovalWorker();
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
    void videoRef.current?.play().catch(() => {});
  }

  function handleSwitchCamera() {
    if (cameraDevices.length < 2) return;
    const nextIdx = (activeDeviceIndex + 1) % cameraDevices.length;
    setActiveDeviceIndex(nextIdx);
    const nextDevice = cameraDevices[nextIdx];
    if (nextDevice) {
      void startCamera(nextDevice.deviceId);
    }
  }

  function handleUseDemoCamera() {
    stopCameraStream();
    setIsDemoCamera(true);
    setCameraReady(true);
    setCameraError(null);
    setCameraModalOpen(false);
    toast({
      variant: "info",
      title: "MODE DEMO KAMERA AKTIF",
      description:
        "Karakter 16-bit transparan siap dijepret untuk menguji penuh Langkah 2, Latar AI, dan Dual-GIF!",
    });
  }

  function handleRequestLeave() {
    if (capturedCount > 0 || activeStep === 3) {
      setExitModalOpen(true);
      return;
    }
    cleanupAllStudioResources();
    router.push("/create?mode=solo");
  }

  function handleConfirmExit() {
    setExitModalOpen(false);
    cleanupAllStudioResources();
    router.push("/create?mode=solo");
  }

  // 6. Upload ke Supabase Storage Signed URL (atau fallback Local Export jika /api/sessions/init 404)
  const uploadArtifactsToCloud = useCallback(
    async (artifacts: PendingRenderedArtifacts) => {
      setRenderStage("uploading");
      setRenderStageLabel("Menginisialisasi sesi & URL unggah...");
      setRenderPercent(82);
      setProcessingProgress(82);
      setRenderError(null);

      try {
        const guestToken = getOrCreateGuestToken();
        const initData = await apiFetch<InitSessionResponseData>(
          "/api/sessions/init",
          {
            method: "POST",
            body: JSON.stringify({
              mode: "solo",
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
          const detail =
            stripRes.error?.message ??
            highlightRes.error?.message ??
            liveStripRes.error?.message ??
            "Sebagian file gagal masuk ke Supabase Storage.";
          throw new Error(detail);
        }

        setRenderStageLabel("Memverifikasi hasil & membuat tautan bagikan...");
        setRenderPercent(96);
        setProcessingProgress(96);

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
        cleanupAllStudioResources();

        toast({
          variant: "success",
          title: "STRIP & DUAL-GIF TERSIMPAN!",
          description: "Tautan hasil aktif selama 7 hari.",
        });

        router.push(`/s/${completed.sessionId}`);
      } catch (error) {
        // Jika endpoint backend tidak ditemukan (404), tampilkan fallback unduh lokal
        if (error instanceof ApiClientError && error.status === 404) {
          revokeLocalExport();
          const exportBundle: LocalExportResult = {
            stripUrl: URL.createObjectURL(artifacts.stripBlob),
            highlightGifUrl: URL.createObjectURL(artifacts.highlightBlob),
            liveStripGifUrl: URL.createObjectURL(artifacts.liveStripBlob),
            highlightDurationMs: artifacts.highlightDurationMs,
            liveStripDurationMs: artifacts.liveStripDurationMs,
            stripBytes: artifacts.stripBlob.size,
            highlightBytes: artifacts.highlightBlob.size,
            liveStripBytes: artifacts.liveStripBlob.size,
            reasonMessage:
              "Server penyimpanan sedang tidak tersedia. Kamu tetap bisa melihat & mengunduh ketiga file asli (Strip PNG + Dual-GIF) langsung di bawah!",
          };
          localExportRef.current = exportBundle;
          setLocalExport(exportBundle);
          setRenderStage("local_ready");
          setRenderPercent(100);
          setProcessingProgress(100);
          return;
        }

        const errMessage =
          error instanceof Error
            ? error.message
            : "Gagal mengunggah hasil foto. Silakan coba simpan ulang.";
        setRenderError(errMessage);
        setRenderStage("error");
      }
    },
    [
      bgValue,
      cleanupAllStudioResources,
      frameStyle,
      gridCols,
      gridRows,
      revokeLocalExport,
      router,
      setCaptureStatus,
      setProcessingProgress,
      toast,
      totalPoses,
    ],
  );

  // 7. Trigger "Simpan & Proses Hasil" di Langkah 3
  async function handleSaveAndProcess() {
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
    setRenderStageLabel("Merender Strip PNG resolusi penuh...");
    setRenderPercent(12);
    setProcessingProgress(12);
    setRenderError(null);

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
          const mapped = 30 + Math.round(pct * 0.24); // 30% -> 54%
          setRenderPercent(mapped);
          setProcessingProgress(mapped);
        },
      );

      setRenderStageLabel("Merender & meng-encode Live-Strip GIF...");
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
          const mapped = 56 + Math.round(pct * 0.22); // 56% -> 78%
          setRenderPercent(mapped);
          setProcessingProgress(mapped);
        },
      );

      // Bebaskan RAM GIF Web Worker segera setelah encoding Dual-GIF tuntas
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

      await uploadArtifactsToCloud(artifacts);
      didComplete = useBoothStore.getState().captureStatus === "completed";
    } catch (error) {
      setRenderError(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat memproses foto strip & Dual-GIF.",
      );
      setRenderStage("error");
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
      void uploadArtifactsToCloud(cached);
    } else {
      void handleSaveAndProcess();
    }
  }

  // Memoize agar detak timer 1 detik tidak membuat array baru & memicu redraw kanvas Langkah 3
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

  const handleRetryBgRemoval = useCallback(() => {
    void proceedToBackgroundStep(true);
  }, [proceedToBackgroundStep]);

  const handleSelectBackgroundAndResetCache = useCallback(
    (type: typeof bgType, value: string) => {
      pendingArtifactsRef.current = null;
      setBackground(type, value);
    },
    [setBackground],
  );

  const handleSelectFilterAndResetCache = useCallback(
    (nextFilter: typeof filter) => {
      pendingArtifactsRef.current = null;
      setFilter(nextFilter);
    },
    [setFilter],
  );

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-on-surface">
      <Navbar
        variant="subpage"
        hideBackLink
        hideFloatingIsland
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-2.5 pb-12 sm:px-6 sm:pt-4">
        {/* Bilah Header Studio: Mode Badge + Timer 05:00 + Aksi Keluar */}
        <div className="mb-2.5 flex flex-col gap-2 sm:mb-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="inline-flex min-h-[32px] items-center gap-1.5 border-2 border-border-strong bg-secondary px-2.5 py-0.5 font-headline text-[11px] font-bold tracking-[0.06em] text-on-secondary shadow-pixel-sm sm:min-h-[36px] sm:gap-2 sm:px-3 sm:py-1 sm:text-xs">
              <Image
                src="/icons/pixel/user-solo.svg"
                alt=""
                width={16}
                height={16}
                className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
              />
              <span>MODE SOLO</span>
            </span>

            <span className="inline-flex min-h-[32px] items-center border-2 border-border-strong bg-surface-elevated px-2 py-0.5 font-mono text-[11px] font-bold text-on-surface shadow-pixel-sm sm:min-h-[36px] sm:px-2.5 sm:py-1 sm:text-xs">
              {gridCols}×{gridRows} • {frameMeta.name}
            </span>

            {isDemoCamera ? (
              <span className="inline-flex min-h-[32px] items-center gap-1.5 border-2 border-border-strong bg-tertiary-container px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-on-surface sm:min-h-[36px] sm:px-2.5 sm:py-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 border border-border-strong bg-tertiary"
                />
                DEMO KAMERA
              </span>
            ) : null}
          </div>

          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end sm:gap-2.5">
            <SessionTimer remainingSec={sessionRemainingSec} />
            <button
              type="button"
              onClick={handleRequestLeave}
              className="btn-arcade inline-flex min-h-[44px] shrink-0 items-center gap-1.5 bg-surface-elevated px-3 py-2 font-headline text-[11px] font-bold tracking-[0.05em] text-on-surface shadow-pixel-pink sm:text-xs"
            >
              <span>← Keluar Studio</span>
            </button>
          </div>
        </div>

        {/* Indikator 4 Langkah Baku (transisi sliding layoutId 2 -> 3) */}
        <BoothStepper activeStep={activeStep} className="mb-3 sm:mb-4" />

        {/* Area Kerja Dinamis: Transisi Halus Langkah 2 <-> Langkah 3 */}
        <AnimatePresence mode="wait" initial={false}>
          {activeStep === 2 ? (
            <motion.section
              key="studio-step-2"
              aria-label="Langkah 2: Sesi Foto Solo"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: stepDirection * 24 }
              }
              animate={{ opacity: 1, x: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: stepDirection * -20 }
              }
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
            >
              {/* Kolom Kiri (~65%): Kamera Live + HUD + Kontrol */}
              <div className="lg:col-span-7 xl:col-span-8">
                <PixelWindow
                  title="KAMERA_SOLO.EXE"
                  liveLed={isTakingPhoto}
                  rightSlot={
                    <span className="border-2 border-border-strong bg-primary-container px-2 py-0.5 font-mono text-[11px] font-bold text-on-surface">
                      POSE {Math.min(capturedCount + 1, totalPoses)}/{totalPoses}
                    </span>
                  }
                  bodyClassName="bg-surface-elevated p-4 sm:p-5"
                >
                  <div className="space-y-3.5">
                    {/* Viewfinder Kanvas 4:3 — Kamera asli pakai <video> native 60fps tanpa beban AI */}
                    <div className="relative mx-auto aspect-[4/3] w-full max-w-[540px] overflow-hidden border-2 border-border-strong bg-on-surface shadow-pixel-sm">
                      {isDemoCamera ? (
                        <canvas
                          ref={viewfinderCanvasRef}
                          width={960}
                          height={720}
                          aria-label="Pratinjau kamera demo Studio Solo"
                          className="block h-full w-full object-cover"
                        />
                      ) : (
                        <video
                          ref={videoRef}
                          playsInline
                          muted
                          autoPlay
                          aria-label="Pratinjau kamera langsung Studio Solo"
                          style={{
                            transform: `scaleX(${transforms.mirror ? -1 : 1}) scale(${transforms.scale})`,
                          }}
                          className="block h-full w-full object-cover transition-transform duration-150 ease-out"
                        />
                      )}

                      {/* HUD Pojok Kiri Atas (tenang saat idle, berkedip hidup saat take foto) */}
                      <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 border-2 border-border-strong bg-surface-elevated/95 px-2 py-0.5 font-headline text-[10px] font-bold tracking-[0.06em] text-on-surface">
                          <span
                            aria-hidden="true"
                            className={`inline-block h-2 w-2 border border-border-strong bg-tertiary ${
                              isTakingPhoto ? "animate-arcade-led" : ""
                            }`}
                          />
                          {isTakingPhoto
                            ? "TAKE FOTO"
                            : isDemoCamera
                              ? "DEMO LIVE"
                              : cameraReady
                                ? "KAMERA LIVE"
                                : "MENYIAPKAN..."}
                        </span>
                      </div>

                      {/* Placeholder jika kamera belum siap & modal ditutup */}
                      {!cameraReady && !isDemoCamera ? (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-surface p-6 text-center">
                          <Image
                            src="/icons/pixel/camera.svg"
                            alt=""
                            width={36}
                            height={36}
                            className="h-9 w-9"
                          />
                          <p className="font-headline text-sm font-bold text-on-surface">
                            KAMERA BELUM AKTIF
                          </p>
                          <div className="flex flex-wrap justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => setCameraModalOpen(true)}
                              className="btn-arcade min-h-[44px] bg-primary px-4 py-2 font-headline text-xs font-bold text-on-primary shadow-pixel-sm"
                            >
                              Aktifkan Kamera
                            </button>
                            <button
                              type="button"
                              onClick={handleUseDemoCamera}
                              className="btn-arcade min-h-[44px] bg-secondary px-4 py-2 font-headline text-xs font-bold text-on-secondary shadow-pixel-sm"
                            >
                              Pakai Mode Demo
                            </button>
                          </div>
                        </div>
                      ) : null}

                      {/* Overlay Countdown 5-4-3-2-1, REC GIF & Shutter Flash */}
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

                    {/* Toolbar Kontrol Kamera */}
                    <CameraControls
                      transforms={transforms}
                      captureStatus={captureStatus}
                      capturedCount={capturedCount}
                      totalPoses={totalPoses}
                      lastCapturedPoseIndex={lastCapturedPoseIndex}
                      cameraCount={cameraDevices.length}
                      isDemoCamera={isDemoCamera}
                      onToggleMirror={() =>
                        updateTransforms({ mirror: !transforms.mirror })
                      }
                      onScaleChange={(scale) => updateTransforms({ scale })}
                      onSwitchCamera={handleSwitchCamera}
                      onStartCapture={handleStartCapture}
                      onRetakeLastPose={handleRetakeLastPose}
                      onContinueToBackground={() =>
                        void proceedToBackgroundStep()
                      }
                    />
                  </div>
                </PixelWindow>
              </div>

              {/* Kolom Kanan (~35%): STRIP_KAMU.EXE Progres Slot Dinamis */}
              <div className="lg:col-span-5 xl:col-span-4">
                <StripProgressPanel
                  gridCols={gridCols}
                  gridRows={gridRows}
                  frameStyle={frameStyle}
                  thumbnailUrls={thumbnailUrls}
                  activePoseIndex={currentPoseIndex}
                  retakeablePoseIndex={lastCapturedPoseIndex}
                  isCapturing={isTakingPhoto}
                  onRetakeLastPose={handleRetakeLastPose}
                  onContinueToBackground={() =>
                    void proceedToBackgroundStep()
                  }
                />
              </div>
            </motion.section>
          ) : (
            <motion.section
              key="studio-step-3"
              aria-label="Langkah 3: Atur Background Gabungan"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: stepDirection * 24 }
              }
              animate={{ opacity: 1, x: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: stepDirection * -20 }
              }
              transition={{ duration: 0.22, ease: EASE_OUT }}
            >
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
                onSelectBackground={handleSelectBackgroundAndResetCache}
                onSelectFilter={handleSelectFilterAndResetCache}
                onRetryBgRemoval={!isDemoCamera ? handleRetryBgRemoval : undefined}
                onBackToRetake={handleRetakeAll}
                onSaveAndProcess={handleSaveAndProcess}
              />
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      <Footer />

      {/* Pop-up Kit 16-bit (Figma 13:1505) */}
      <CameraPermissionModal
        open={cameraModalOpen}
        mode={cameraModalMode}
        errorMessage={cameraError}
        onRequestCamera={() => void startCamera()}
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
    </div>
  );
}
