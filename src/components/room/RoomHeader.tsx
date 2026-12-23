"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Bookmark,
  Check,
  Copy,
  History,
  Lock,
  Moon,
  QrCode,
  Settings,
  ShieldCheck,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useNotifications } from "@/components/providers/NotificationProvider";
import { useIdentity } from "@/components/providers/IdentityProvider";
import { formatCountdown } from "@/lib/utils/format";
import type { SoraRoom } from "@/lib/types/sora";

interface RoomHeaderProps {
  room: SoraRoom;
  onlineCount: number;
  isHost: boolean;
  onOpenQR: () => void;
  onOpenSettings: () => void;
  onOpenActivity: () => void;
}

export function RoomHeader({
  room,
  onlineCount,
  isHost,
  onOpenQR,
  onOpenSettings,
  onOpenActivity,
}: RoomHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const {
    soundEnabled,
    toggleSound,
    desktopPermission,
    requestDesktopPermission,
    isRoomMuted,
    toggleRoomMute,
    notify,
  } = useNotifications();
  const { profile, toggleBookmark } = useIdentity();

  const [copied, setCopied] = React.useState(false);
  const muted = isRoomMuted(room.code);
  const isBookmarked = profile?.bookmarkedRoomCodes.includes(room.code) ?? false;

  const copyCode = () => {
    navigator.clipboard.writeText(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    notify({ title: `Copied ${room.code}`, variant: "info" });
  };

  return (
    <header className="sora-glass sticky top-0 z-30 border-b border-[var(--sora-border)]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Left: Back + Title + Badges */}
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            aria-label="Back to Hub"
            className="rounded-xl border border-[var(--sora-border)] p-2 text-[var(--sora-text-muted)] hover:text-[var(--sora-text)] hover:bg-white/5 transition"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-extrabold tracking-tight sm:text-lg">
                {room.name}
              </h1>

              <button
                type="button"
                onClick={copyCode}
                title="Copy Sky code"
                className="font-mono-sora inline-flex items-center gap-1 rounded-lg bg-sky-400/15 px-2 py-0.5 text-[11px] font-bold text-sky-400 hover:bg-sky-400/25 transition"
              >
                {room.code}
                {copied ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>

              {room.isE2EE && (
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-300 border border-violet-400/30">
                  <ShieldCheck className="h-3 w-3" />
                  E2EE 封印
                </span>
              )}

              {room.isPasswordProtected && !room.isE2EE && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  <Lock className="h-3 w-3" />
                  Sealed
                </span>
              )}

              {room.rules.locked && (
                <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                  Locked
                </span>
              )}
            </div>

            <div className="mt-0.5 flex items-center gap-3 text-[11px] text-[var(--sora-text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {onlineCount} online
              </span>
              {room.expiresAt && (
                <span>Expires in {formatCountdown(room.expiresAt)}</span>
              )}
              {!room.expiresAt && <span>Pinned Sky</span>}
            </div>
          </div>
        </div>

        {/* Right: Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenQR}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400/15 border border-sky-400/30 px-3 py-1.5 text-xs font-semibold text-sky-400 hover:bg-sky-400/25 transition"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Invite / QR</span>
          </button>

          <button
            type="button"
            aria-label="Bookmark Sky"
            onClick={() => toggleBookmark(room.code)}
            className={`rounded-xl border border-[var(--sora-border)] p-2 transition ${
              isBookmarked
                ? "text-amber-400 bg-amber-400/10"
                : "text-[var(--sora-text-muted)] hover:bg-white/5"
            }`}
          >
            <Bookmark className="h-4 w-4" />
          </button>

          {desktopPermission === "default" && (
            <button
              type="button"
              onClick={requestDesktopPermission}
              title="Enable desktop notifications"
              className="hidden md:inline-flex items-center gap-1 rounded-xl border border-[var(--sora-border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--sora-text-muted)] hover:bg-white/5 transition"
            >
              <Bell className="h-3.5 w-3.5" />
              Alerts
            </button>
          )}

          <button
            type="button"
            aria-label={muted ? "Unmute room" : "Mute room (DND)"}
            title={muted ? "Unmute room" : "Mute room (DND)"}
            onClick={() => toggleRoomMute(room.code)}
            className={`rounded-xl border border-[var(--sora-border)] p-2 transition ${
              muted
                ? "text-rose-400 bg-rose-500/10"
                : "text-[var(--sora-text-muted)] hover:bg-white/5"
            }`}
          >
            {muted ? (
              <BellOff className="h-4 w-4" />
            ) : (
              <Bell className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            aria-label={soundEnabled ? "Mute chimes" : "Enable chimes"}
            title={soundEnabled ? "Mute chimes" : "Enable chimes"}
            onClick={toggleSound}
            className="rounded-xl border border-[var(--sora-border)] p-2 text-[var(--sora-text-muted)] hover:bg-white/5 transition"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            aria-label="Toggle theme"
            onClick={toggleTheme}
            className="rounded-xl border border-[var(--sora-border)] p-2 text-[var(--sora-text-muted)] hover:bg-white/5 transition"
          >
            {theme === "twilight" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenActivity}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sora-border)] px-3 py-1.5 text-xs font-semibold hover:bg-white/5 transition"
          >
            <History className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden sm:inline">Timeline</span>
          </button>

          {isHost && (
            <button
              type="button"
              aria-label="Host settings"
              onClick={onOpenSettings}
              className="rounded-xl border border-[var(--sora-border)] p-2 text-[var(--sora-text-muted)] hover:text-sky-400 hover:bg-white/5 transition"
            >
              <Settings className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
