"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  TRANSITION_OVERLAY_ENTER,
  TRANSITION_OVERLAY_EXIT,
} from "@/lib/motion/presets";

export type ToastVariant = "success" | "info" | "warning" | "error";

export interface ToastInput {
  variant: ToastVariant;
  title: string;
  description?: string;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_META: Record<
  ToastVariant,
  { badgeBg: string; badgeText: string; glyph: string; titleColor: string }
> = {
  success: {
    badgeBg: "bg-tertiary",
    badgeText: "text-on-tertiary",
    glyph: "✓",
    titleColor: "text-on-surface",
  },
  info: {
    badgeBg: "bg-secondary",
    badgeText: "text-on-secondary",
    glyph: "i",
    titleColor: "text-on-surface",
  },
  warning: {
    badgeBg: "bg-primary-container",
    badgeText: "text-on-primary-container",
    glyph: "!",
    titleColor: "text-on-surface",
  },
  error: {
    badgeBg: "bg-error",
    badgeText: "text-on-error",
    glyph: "×",
    titleColor: "text-error",
  },
};

const DEFAULT_TOAST_DURATION_MS = 3500;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const durationMs = input.durationMs ?? DEFAULT_TOAST_DURATION_MS;

      setToasts((prev) => [...prev.slice(-3), { ...input, id }]);

      const timer = setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo(() => ({ toast, dismissToast }), [toast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed top-16 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 sm:top-auto sm:bottom-4"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((item) => {
            const meta = VARIANT_META[item.variant];
            return (
              <motion.div
                layout
                key={item.id}
                role={item.variant === "error" ? "alert" : "status"}
                initial={{ opacity: 0, x: 24, scale: 0.96 }}
                animate={{
                  opacity: 1,
                  x: 0,
                  scale: 1,
                  transition: TRANSITION_OVERLAY_ENTER,
                }}
                exit={{
                  opacity: 0,
                  x: 24,
                  scale: 0.97,
                  transition: TRANSITION_OVERLAY_EXIT,
                }}
                className="pointer-events-auto flex items-center justify-between gap-3 border-2 border-border-strong bg-surface-elevated p-3.5 shadow-pixel-md"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center border-2 border-border-strong font-headline text-xs font-bold ${meta.badgeBg} ${meta.badgeText}`}
                  >
                    {meta.glyph}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`font-headline text-xs font-bold tracking-[0.05em] ${meta.titleColor}`}
                    >
                      {item.title}
                    </p>
                    {item.description ? (
                      <p className="mt-0.5 text-xs font-medium text-on-surface-muted">
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Tutup notifikasi"
                  className="btn-arcade flex h-11 min-h-[44px] w-11 min-w-[44px] shrink-0 items-center justify-center bg-surface-tinted font-headline text-xs font-bold text-on-surface"
                >
                  ×
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast wajib dipakai di dalam <ToastProvider>.");
  }
  return ctx;
}
