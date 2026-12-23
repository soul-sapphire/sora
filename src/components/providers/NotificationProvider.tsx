"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  Info,
  Flame,
  X,
} from "lucide-react";
import { playSkyChime, type ChimeKind } from "@/lib/utils/sound";
import { updateFaviconBadge } from "@/lib/utils/favicon";

export type ToastVariant = "info" | "success" | "warning" | "burn";

export interface SoraToast {
  id: string;
  title: string;
  message?: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

interface NotificationContextValue {
  soundEnabled: boolean;
  toggleSound: () => void;
  desktopPermission: NotificationPermission | "unsupported";
  requestDesktopPermission: () => Promise<void>;
  isRoomMuted: (roomCode: string) => boolean;
  toggleRoomMute: (roomCode: string) => void;
  notify: (
    opts: Omit<SoraToast, "id"> & {
      chime?: ChimeKind;
      roomCode?: string;
      desktopBody?: string;
    }
  ) => void;
  dismissToast: (id: string) => void;
}

const NotificationContext = createContext<NotificationContextValue>({
  soundEnabled: true,
  toggleSound: () => {},
  desktopPermission: "default",
  requestDesktopPermission: async () => {},
  isRoomMuted: () => false,
  toggleRoomMute: () => {},
  notify: () => {},
  dismissToast: () => {},
});

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [toasts, setToasts] = useState<SoraToast[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mutedRooms, setMutedRooms] = useState<Record<string, boolean>>({});
  const [, setUnreadCount] = useState(0);
  const [desktopPermission, setDesktopPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");

  useEffect(() => {
    const savedSound = localStorage.getItem("sora-sound");
    if (savedSound === "false") setSoundEnabled(false);

    try {
      const savedMutes = localStorage.getItem("sora-muted-rooms");
      if (savedMutes) setMutedRooms(JSON.parse(savedMutes));
    } catch {
      // ignore
    }

    if (typeof Notification === "undefined") {
      setDesktopPermission("unsupported");
    } else {
      setDesktopPermission(Notification.permission);
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setUnreadCount(0);
        updateFaviconBadge(0);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem("sora-sound", String(next));
      return next;
    });
  }, []);

  const isRoomMuted = useCallback(
    (roomCode: string) => Boolean(mutedRooms[roomCode]),
    [mutedRooms]
  );

  const toggleRoomMute = useCallback((roomCode: string) => {
    setMutedRooms((prev) => {
      const next = { ...prev, [roomCode]: !prev[roomCode] };
      localStorage.setItem("sora-muted-rooms", JSON.stringify(next));
      return next;
    });
  }, []);

  const requestDesktopPermission = useCallback(async () => {
    if (typeof Notification === "undefined") return;
    const perm = await Notification.requestPermission();
    setDesktopPermission(perm);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (
      opts: Omit<SoraToast, "id"> & {
        chime?: ChimeKind;
        roomCode?: string;
        desktopBody?: string;
      }
    ) => {
      const muted = opts.roomCode ? Boolean(mutedRooms[opts.roomCode]) : false;
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          title: opts.title,
          message: opts.message,
          variant: opts.variant,
          actionLabel: opts.actionLabel,
          onAction: opts.onAction,
          secondaryLabel: opts.secondaryLabel,
          onSecondary: opts.onSecondary,
        },
      ]);

      if (!opts.actionLabel) {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 4800);
      }

      if (!muted && opts.chime) {
        playSkyChime(opts.chime, soundEnabled);
      }

      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        setUnreadCount((c) => {
          const next = c + 1;
          updateFaviconBadge(next);
          return next;
        });

        if (
          !muted &&
          opts.desktopBody &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          new Notification(opts.title, {
            body: opts.desktopBody,
            icon: "/icons/icon.svg",
          });
        }
      }
    },
    [mutedRooms, soundEnabled]
  );

  return (
    <NotificationContext.Provider
      value={{
        soundEnabled,
        toggleSound,
        desktopPermission,
        requestDesktopPermission,
        isRoomMuted,
        toggleRoomMute,
        notify,
        dismissToast,
      }}
    >
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[80] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0 pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              className="sora-glass pointer-events-auto rounded-2xl p-3.5 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 shrink-0">
                  {toast.variant === "success" && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  )}
                  {toast.variant === "warning" && (
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                  )}
                  {toast.variant === "burn" && (
                    <Flame className="h-4 w-4 text-rose-400" />
                  )}
                  {toast.variant === "info" && (
                    <Info className="h-4 w-4 text-sky-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug">
                    {toast.title}
                  </p>
                  {toast.message && (
                    <p className="mt-0.5 text-xs text-[var(--sora-text-muted)] line-clamp-2">
                      {toast.message}
                    </p>
                  )}
                  {(toast.actionLabel || toast.secondaryLabel) && (
                    <div className="mt-2.5 flex items-center gap-2">
                      {toast.actionLabel && (
                        <button
                          type="button"
                          onClick={() => {
                            toast.onAction?.();
                            dismissToast(toast.id);
                          }}
                          className="rounded-lg bg-sky-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition"
                        >
                          {toast.actionLabel}
                        </button>
                      )}
                      {toast.secondaryLabel && (
                        <button
                          type="button"
                          onClick={() => {
                            toast.onSecondary?.();
                            dismissToast(toast.id);
                          }}
                          className="rounded-lg border border-[var(--sora-border)] px-2.5 py-1 text-xs font-medium hover:bg-white/5 transition"
                        >
                          {toast.secondaryLabel}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => dismissToast(toast.id)}
                  className="rounded-lg p-1 text-[var(--sora-text-muted)] hover:bg-white/10 transition"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}

export { Bell };
