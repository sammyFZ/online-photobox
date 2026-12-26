/// <reference lib="webworker" />

/**
 * Web Worker khusus AI HD Background Removal (`@imgly/background-removal`).
 *
 * Kenapa wajib di Web Worker?
 * - Inferensi ONNX/WASM `isnet_fp16` sangat berat bagi CPU. Jika dijalankan di main thread,
 *   UI browser akan freeze 100%, tombol `Lewati` tidak bisa diklik, dan animasi cut-scene macet.
 * - Dengan Web Worker terpisah, UI 60fps tetap mulus, progress selalu hidup, dan tombol
 *   `Lewati` / `×` bisa memanggil `worker.terminate()` untuk pembatalan instan (< 10ms).
 */

import type { Config } from "@imgly/background-removal";

export type BgRemovalModelName = "isnet_fp16" | "isnet_quint8";

export interface BgRemovalWorkerRequest {
  id: string;
  buffer: ArrayBuffer;
  mimeType: string;
}

export type BgRemovalWorkerResponse =
  | {
      type: "progress";
      id: string;
      phase: "download" | "compute";
      ratio: number;
    }
  | {
      type: "done";
      id: string;
      modelUsed: BgRemovalModelName;
      buffer: ArrayBuffer;
    }
  | {
      type: "error";
      id: string;
      message: string;
    };

let preferredModel: BgRemovalModelName = "isnet_fp16";
let modulePromise: Promise<typeof import("@imgly/background-removal")> | null =
  null;

function loadImglyModule() {
  if (!modulePromise) {
    modulePromise = import("@imgly/background-removal");
  }
  return modulePromise;
}

function makeConfig(
  model: BgRemovalModelName,
  jobId: string,
  workerScope: DedicatedWorkerGlobalScope,
): Config {
  return {
    model,
    output: {
      format: "image/png",
      quality: model === "isnet_fp16" ? 0.92 : 0.9,
    },
    progress: (key: string, current: number, total: number) => {
      const ratio = total > 0 ? Math.max(0, Math.min(1, current / total)) : 0;
      const phase: "download" | "compute" = key.startsWith("fetch:")
        ? "download"
        : "compute";
      const msg: BgRemovalWorkerResponse = {
        type: "progress",
        id: jobId,
        phase,
        ratio,
      };
      workerScope.postMessage(msg);
    },
  };
}

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.onmessage = async (
  event: MessageEvent<BgRemovalWorkerRequest>,
) => {
  const { id, buffer, mimeType } = event.data;

  try {
    const inputBlob = new Blob([buffer], { type: mimeType || "image/png" });
    const mod = await loadImglyModule();

    let resultBlob: Blob;
    let modelUsed: BgRemovalModelName = preferredModel;

    if (preferredModel === "isnet_fp16") {
      try {
        resultBlob = await mod.removeBackground(
          inputBlob,
          makeConfig("isnet_fp16", id, workerScope),
        );
        modelUsed = "isnet_fp16";
      } catch {
        // Fallback otomatis ke model lebih ringan bila perangkat gagal memuat fp16
        preferredModel = "isnet_quint8";
        modelUsed = "isnet_quint8";
        resultBlob = await mod.removeBackground(
          inputBlob,
          makeConfig("isnet_quint8", id, workerScope),
        );
      }
    } else {
      resultBlob = await mod.removeBackground(
        inputBlob,
        makeConfig("isnet_quint8", id, workerScope),
      );
      modelUsed = "isnet_quint8";
    }

    const outBuffer = await resultBlob.arrayBuffer();
    const doneMsg: BgRemovalWorkerResponse = {
      type: "done",
      id,
      modelUsed,
      buffer: outBuffer,
    };
    workerScope.postMessage(doneMsg, [outBuffer]);
  } catch (error) {
    const errMsg: BgRemovalWorkerResponse = {
      type: "error",
      id,
      message:
        error instanceof Error
          ? error.message
          : "Gagal menghapus latar dengan AI HD.",
    };
    workerScope.postMessage(errMsg);
  }
};
