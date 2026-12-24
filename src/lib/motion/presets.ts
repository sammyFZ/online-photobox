import type { Transition } from "motion/react";

/**
 * Kurva easing baku DuoSnap (Emil Kowalski / Jakub Krehel / Jhey Tompkins).
 * Menghindari built-in `ease` / `ease-in` agar respons terasa tegas & taktil.
 */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;

/** Transisi UI cepat untuk kontrol rutin (tab, dropdown, paginasi) < 250ms. */
export const TRANSITION_UI: Transition = {
  duration: 0.18,
  ease: EASE_OUT,
};

/** Transisi masuk/keluar untuk modal, drawer, dan toast. */
export const TRANSITION_OVERLAY_ENTER: Transition = {
  duration: 0.22,
  ease: EASE_OUT,
};

export const TRANSITION_OVERLAY_EXIT: Transition = {
  duration: 0.14,
  ease: EASE_OUT,
};

/** Spring responsif untuk sliding indicator (toggle Duo/Solo, Dynamic Island). */
export const SPRING_SNAPPY: Transition = {
  type: "spring",
  duration: 0.34,
  bounce: 0.16,
};

/** Spring playful khusus momen delight (Hero Mini-Booth, cetak strip, tiket). */
export const SPRING_PLAYFUL: Transition = {
  type: "spring",
  duration: 0.46,
  bounce: 0.22,
};

/** Spring ekspresif untuk section reveal saat scroll di halaman marketing. */
export const SPRING_SCROLL_REVEAL: Transition = {
  type: "spring",
  duration: 0.58,
  bounce: 0.16,
};

/** Konfigurasi spring untuk 3D tilt halus mengikuti pointer di Hero desktop. */
export const SPRING_TILT = {
  stiffness: 180,
  damping: 20,
  mass: 0.5,
} as const;

/** Konfigurasi spring untuk scroll progress bar & parallax layer. */
export const SPRING_SCROLL_TRACK = {
  stiffness: 140,
  damping: 24,
  mass: 0.35,
} as const;
