/**
 * Penyimpanan cutout hasil jepretan di memori (di luar Zustand!).
 *
 * Aturan Keras DuoSnap (AGENTS.md & Architecture.md):
 * - DILARANG menyimpan `ImageBitmap`, `HTMLCanvasElement`, atau Base64 besar di Zustand.
 * - WAJIB memanggil `.close()` pada setiap `ImageBitmap` saat pose ditimpa, retake,
 *   keluar studio, timeout, atau setelah upload berhasil agar RAM mobile tidak bocor.
 */

export interface CapturedPoseMemory {
  poseIndex: number;
  /** Cutout statis transparan RGBA (resolusi slot) untuk strip.png */
  staticCutout: ImageBitmap;
  /** Deretan frame klip pendek transparan RGBA (480x360 @ 10fps) untuk Dual-GIF */
  clipCutouts: ImageBitmap[];
  /** True jika AI Background Removal aktif saat pose diambil */
  hasTransparency: boolean;
  /** Timestamp pengambilan pose (ms) */
  capturedAt: number;
}

function safeCloseBitmap(bitmap: ImageBitmap | null | undefined): void {
  if (!bitmap) return;
  try {
    bitmap.close();
  } catch {
    // Abaikan jika bitmap sudah pernah ditutup sebelumnya
  }
}

function disposePose(pose: CapturedPoseMemory | undefined): void {
  if (!pose) return;
  safeCloseBitmap(pose.staticCutout);
  for (const frame of pose.clipCutouts) {
    safeCloseBitmap(frame);
  }
  pose.clipCutouts.length = 0;
}

export class CutoutMemoryStore {
  private readonly poses = new Map<number, CapturedPoseMemory>();

  /**
   * Menyimpan cutout untuk `poseIndex` tertentu.
   * Jika `poseIndex` sudah terisi sebelumnya, `ImageBitmap` lama otomatis ditutup (`.close()`).
   */
  setPose(pose: CapturedPoseMemory): void {
    const existing = this.poses.get(pose.poseIndex);
    if (existing && existing !== pose) {
      disposePose(existing);
    }
    this.poses.set(pose.poseIndex, pose);
  }

  getPose(poseIndex: number): CapturedPoseMemory | undefined {
    return this.poses.get(poseIndex);
  }

  /**
   * Mengembalikan seluruh pose terurut dari `poseIndex` terkecil ke terbesar.
   */
  getAllPoses(): CapturedPoseMemory[] {
    return Array.from(this.poses.values()).sort(
      (a, b) => a.poseIndex - b.poseIndex,
    );
  }

  getPoseCount(): number {
    return this.poses.size;
  }

  /**
   * Mengembalikan true jika minimal 1 pose diambil dengan AI Background Removal aktif.
   */
  hasAnyTransparency(): boolean {
    for (const pose of this.poses.values()) {
      if (pose.hasTransparency) return true;
    }
    return false;
  }

  /**
   * Mengembalikan true hanya jika seluruh pose (0..expectedCount-1) sudah memiliki transparansi.
   */
  areAllPosesTransparent(expectedCount: number): boolean {
    if (expectedCount <= 0 || this.poses.size < expectedCount) {
      return false;
    }
    for (let i = 0; i < expectedCount; i += 1) {
      const pose = this.poses.get(i);
      if (!pose || !pose.hasTransparency) {
        return false;
      }
    }
    return true;
  }

  /**
   * Memperbarui HANYA `staticCutout` pada pose tertentu (misalnya hasil polesan AI HD)
   * tanpa menyentuh atau menutup `clipCutouts`.
   *
   * Jika `poseIndex` sudah tidak ada (mis. user sudah retake / keluar saat proses HD berjalan),
   * `nextStaticCutout` langsung ditutup (`.close()`) dan mengembalikan `false` agar RAM aman.
   */
  updateStaticCutout(
    poseIndex: number,
    nextStaticCutout: ImageBitmap,
    hasTransparency: boolean,
  ): boolean {
    const existing = this.poses.get(poseIndex);
    if (!existing) {
      safeCloseBitmap(nextStaticCutout);
      return false;
    }

    if (existing.staticCutout !== nextStaticCutout) {
      safeCloseBitmap(existing.staticCutout);
      existing.staticCutout = nextStaticCutout;
    }
    existing.hasTransparency = existing.hasTransparency || hasTransparency;
    return true;
  }

  /**
   * Memperbarui deretan `clipCutouts` pada pose tertentu (hasil MediaPipe batch untuk Dual-GIF)
   * sambil menutup seluruh `ImageBitmap` klip lama agar RAM GPU tidak bocor.
   */
  updateClipCutouts(
    poseIndex: number,
    nextClipCutouts: ImageBitmap[],
  ): boolean {
    const existing = this.poses.get(poseIndex);
    if (!existing) {
      for (const frame of nextClipCutouts) {
        safeCloseBitmap(frame);
      }
      return false;
    }

    const nextSet = new Set(nextClipCutouts);
    for (const oldFrame of existing.clipCutouts) {
      if (!nextSet.has(oldFrame)) {
        safeCloseBitmap(oldFrame);
      }
    }
    existing.clipCutouts = nextClipCutouts;
    return true;
  }

  /**
   * Menghapus satu pose dan membebaskan semua `ImageBitmap`-nya.
   */
  clearPose(poseIndex: number): void {
    const existing = this.poses.get(poseIndex);
    if (!existing) return;
    disposePose(existing);
    this.poses.delete(poseIndex);
  }

  /**
   * Menghapus seluruh pose dan memanggil `.close()` pada semua `ImageBitmap` di RAM.
   */
  clearAll(): void {
    for (const pose of this.poses.values()) {
      disposePose(pose);
    }
    this.poses.clear();
  }
}

/** Singleton global yang dipakai oleh Studio Solo & Studio Duo. */
export const cutoutStore = new CutoutMemoryStore();
