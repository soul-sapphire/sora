"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { WatchPartyState } from "@/lib/types/sora";

interface WatchPartyPlayerProps {
  src: string;
  fileId: string;
  fileName: string;
  mediaType: "video" | "audio";
  myUid: string;
  watchParty: WatchPartyState;
  onSyncState: (patch: Partial<WatchPartyState>) => void;
  onSendReaction: (emoji: string) => void;
  incomingReactions: { id: string; emoji: string }[];
}

const REACTIONS = ["🔥", "😂", "😮", "❤️", "👏", "✨"];
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const ASPECT_MODES = [
  { id: "contain", label: "Fit" },
  { id: "cover", label: "Fill" },
  { id: "16/9", label: "16:9" },
  { id: "4/3", label: "4:3" },
] as const;

function formatMediaTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "0:00";
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function WatchPartyPlayer({
  src,
  fileId,
  fileName,
  mediaType,
  myUid,
  watchParty,
  onSyncState,
  onSendReaction,
  incomingReactions,
}: WatchPartyPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isApplyingRemoteRef = useRef(false);

  const [syncEnabled, setSyncEnabled] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [aspectMode, setAspectMode] =
    useState<(typeof ASPECT_MODES)[number]["id"]>("contain");

  const getEl = (): HTMLMediaElement | null =>
    mediaType === "video" ? mediaRef.current : audioRef.current;

  const isActivePartyFile = watchParty.activeFileId === fileId;

  // Watch Together remote sync
  useEffect(() => {
    if (!syncEnabled || !isActivePartyFile) return;
    const el = getEl();
    if (!el) return;

    isApplyingRemoteRef.current = true;

    const elapsedSec = watchParty.isPlaying
      ? Math.max(0, (Date.now() - watchParty.updatedAt) / 1000) *
        (watchParty.playbackRate || 1)
      : 0;
    const expectedTime = watchParty.currentTime + elapsedSec;

    if (Math.abs(el.currentTime - expectedTime) > 1.5) {
      el.currentTime = expectedTime;
    }

    if (el.playbackRate !== (watchParty.playbackRate || 1)) {
      el.playbackRate = watchParty.playbackRate || 1;
      setPlaybackRate(watchParty.playbackRate || 1);
    }

    if (watchParty.isPlaying && el.paused) {
      el.play().catch(() => {});
    } else if (!watchParty.isPlaying && !el.paused) {
      el.pause();
    }

    const timer = setTimeout(() => {
      isApplyingRemoteRef.current = false;
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncEnabled, isActivePartyFile, watchParty]);

  const emitSync = (playing: boolean) => {
    if (!syncEnabled || isApplyingRemoteRef.current) return;
    const el = getEl();
    if (!el) return;
    onSyncState({
      activeFileId: fileId,
      isPlaying: playing,
      currentTime: el.currentTime,
      playbackRate: el.playbackRate,
      hostUid: myUid,
      updatedAt: Date.now(),
    });
  };

  const togglePlay = () => {
    const el = getEl();
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const seekBy = (delta: number) => {
    const el = getEl();
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + delta));
    emitSync(!el.paused);
  };

  const changeVolume = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    setMuted(clamped === 0);
    const el = getEl();
    if (el) {
      el.volume = clamped;
      el.muted = clamped === 0;
    }
  };

  const toggleMute = () => {
    const el = getEl();
    if (!el) return;
    const next = !muted;
    el.muted = next;
    setMuted(next);
  };

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length] ?? 1;
    setPlaybackRate(next);
    const el = getEl();
    if (el) {
      el.playbackRate = next;
      emitSync(!el.paused);
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const togglePiP = async () => {
    if (mediaType !== "video" || !mediaRef.current) return;
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture().catch(() => {});
    } else if (document.pictureInPictureEnabled) {
      await mediaRef.current.requestPictureInPicture().catch(() => {});
    }
  };

  const takeSnapshot = () => {
    const video = mediaRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName}-snapshot.png`;
    a.click();
  };

  // Keyboard shortcuts (Space, Left/Right, M, F)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seekBy(10);
      } else if (e.key.toLowerCase() === "m") {
        toggleMute();
      } else if (e.key.toLowerCase() === "f" && mediaType === "video") {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [muted, playbackRate, mediaType]);

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      className="sora-glass relative w-full overflow-hidden rounded-2xl border border-white/15 bg-slate-950/90 shadow-2xl"
    >
      {/* Media Viewport */}
      {mediaType === "video" ? (
        <div
          onClick={togglePlay}
          onDoubleClick={toggleFullscreen}
          className="relative flex items-center justify-center bg-black cursor-pointer"
        >
          <video
            ref={mediaRef}
            src={src}
            playsInline
            loop={loop}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onPlay={() => {
              setIsPlaying(true);
              emitSync(true);
            }}
            onPause={() => {
              setIsPlaying(false);
              emitSync(false);
            }}
            onSeeked={(e) => emitSync(!e.currentTarget.paused)}
            style={{
              aspectRatio:
                aspectMode === "16/9"
                  ? "16 / 9"
                  : aspectMode === "4/3"
                  ? "4 / 3"
                  : undefined,
            }}
            className={`max-h-[62vh] w-full ${
              aspectMode === "cover" ? "object-cover" : "object-contain"
            }`}
          />

          {/* Floating Live Reactions */}
          <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center gap-3">
            {incomingReactions.map((r) => (
              <span key={r.id} className="animate-bounce text-2xl drop-shadow-lg">
                {r.emoji}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center space-y-3 bg-gradient-to-b from-sky-500/10 to-transparent">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-400/20 text-sky-400">
            <Volume2 className="h-8 w-8" />
          </div>
          <p className="text-sm font-bold truncate max-w-md">{fileName}</p>
          <audio
            ref={audioRef}
            src={src}
            loop={loop}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onPlay={() => {
              setIsPlaying(true);
              emitSync(true);
            }}
            onPause={() => {
              setIsPlaying(false);
              emitSync(false);
            }}
            onSeeked={(e) => emitSync(!e.currentTarget.paused)}
          />
        </div>
      )}

      {/* VLC-Style Control Deck */}
      <div className="space-y-2.5 border-t border-white/10 bg-slate-950/95 px-4 py-3">
        {/* Seek Scrubber */}
        <div className="flex items-center gap-3">
          <span className="font-mono-sora text-[11px] text-slate-300 w-12 text-right">
            {formatMediaTime(currentTime)}
          </span>
          <input
            type="range"
            aria-label="Seek timeline"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={(e) => {
              const t = Number(e.target.value);
              setCurrentTime(t);
              const el = getEl();
              if (el) el.currentTime = t;
            }}
            style={{
              background: `linear-gradient(to right, #38BDF8 ${progressPct}%, rgba(255,255,255,0.15) ${progressPct}%)`,
            }}
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full accent-sky-400"
          />
          <span className="font-mono-sora text-[11px] text-slate-400 w-12">
            {formatMediaTime(duration)}
          </span>
        </div>

        {/* Transport & VLC Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-400 text-slate-950 hover:bg-sky-300 transition"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              title="Back 10s (Left Arrow)"
              className="rounded-xl border border-white/10 p-2 text-slate-300 hover:bg-white/10 transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              title="Forward 10s (Right Arrow)"
              className="rounded-xl border border-white/10 p-2 text-slate-300 hover:bg-white/10 transition"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>

            {/* Volume */}
            <div className="flex items-center gap-1.5 pl-1">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "Unmute" : "Mute"}
                className="rounded-xl p-1.5 text-slate-300 hover:bg-white/10"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => changeVolume(Number(e.target.value))}
                className="hidden sm:block w-20 h-1 cursor-pointer accent-sky-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={cycleSpeed}
              title="Playback speed"
              className="font-mono-sora rounded-xl border border-white/15 px-2.5 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-white/10 transition"
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              title="Loop playback"
              className={`rounded-xl border p-1.5 transition ${
                loop
                  ? "border-sky-400 bg-sky-400/20 text-sky-300"
                  : "border-white/15 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>

            {mediaType === "video" && (
              <>
                <select
                  aria-label="Aspect ratio"
                  value={aspectMode}
                  onChange={(e) =>
                    setAspectMode(
                      e.target.value as (typeof ASPECT_MODES)[number]["id"]
                    )
                  }
                  className="rounded-xl border border-white/15 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 outline-none"
                >
                  {ASPECT_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={takeSnapshot}
                  title="Take snapshot (PNG)"
                  className="rounded-xl border border-white/15 p-1.5 text-slate-300 hover:bg-white/10 transition"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={togglePiP}
                  title="Picture-in-Picture"
                  className="rounded-xl border border-white/15 p-1.5 text-slate-300 hover:bg-white/10 transition"
                >
                  <PictureInPicture2 className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title="Fullscreen (F)"
                  className="rounded-xl border border-white/15 p-1.5 text-slate-300 hover:bg-white/10 transition"
                >
                  {isFullscreen ? (
                    <Minimize className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize className="h-3.5 w-3.5" />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                const next = !syncEnabled;
                setSyncEnabled(next);
                const el = getEl();
                if (next && el) {
                  onSyncState({
                    activeFileId: fileId,
                    isPlaying: !el.paused,
                    currentTime: el.currentTime,
                    playbackRate: el.playbackRate,
                    hostUid: myUid,
                    updatedAt: Date.now(),
                  });
                }
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                syncEnabled
                  ? "bg-sky-400 text-slate-950"
                  : "border border-white/15 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              {syncEnabled ? "Synced" : "Watch Together"}
            </button>
          </div>
        </div>

        {/* Live Reactions Row */}
        {mediaType === "video" && (
          <div className="flex items-center justify-between border-t border-white/10 pt-2">
            <span className="text-[10px] text-slate-400">
              Shortcuts: Space (Play) · ←/→ (±10s) · M (Mute) · F (Fullscreen)
            </span>
            <div className="flex items-center gap-1">
              {REACTIONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => onSendReaction(em)}
                  className="rounded-lg px-1.5 py-0.5 text-sm hover:bg-white/10 transition"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
