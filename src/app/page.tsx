"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  Cloud,
  Plus,
  Smartphone,
  Sun,
  Moon,
  Zap,
  ShieldCheck,
} from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useIdentity } from "@/components/providers/IdentityProvider";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import { CreateSkyModal } from "@/components/hub/CreateSkyModal";
import { PublicSkyDirectory } from "@/components/hub/PublicSkyDirectory";
import { normalizeRoomCode } from "@/lib/utils/room-code";

export default function HomePage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { profile, deviceLabel, setShowProfileModal } = useIdentity();

  const [joinCode, setJoinCode] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeRoomCode(joinCode);
    if (!normalized) return;
    router.push(`/r/${normalized}`);
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      {/* Subtle Kanji Watermark */}
      <div
        aria-hidden="true"
        className="font-jp-sora pointer-events-none fixed right-[-2rem] top-12 select-none text-[18rem] font-bold leading-none text-sky-400/[0.03] sm:text-[26rem]"
      >
        空
      </div>

      {/* Top Navigation */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-400/15 border border-sky-400/30 shadow-lg shadow-sky-500/10">
            <span className="font-jp-sora text-lg font-bold text-sky-400">
              空
            </span>
          </div>
          <div>
            <span className="text-base font-extrabold tracking-tight">
              Sora
            </span>
            <span className="ml-1.5 text-xs font-medium text-[var(--sora-text-muted)]">
              空
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href="/my-sky"
            className="sora-card hidden sm:inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold hover:border-sky-400/40 transition"
          >
            <Smartphone className="h-3.5 w-3.5 text-sky-400" />
            My Sky
          </Link>

          <button
            type="button"
            aria-label="Toggle theme"
            onClick={toggleTheme}
            className="sora-card rounded-xl p-2 text-[var(--sora-text-muted)] hover:text-[var(--sora-text)] transition"
          >
            {theme === "twilight" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {profile && (
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="sora-card flex items-center gap-2 rounded-xl py-1 pl-1.5 pr-3 hover:border-sky-400/40 transition"
            >
              <AvatarBadge
                avatarType={profile.avatarType}
                avatarValue={profile.avatarValue}
                accentColor={profile.accentColor}
                size="xs"
                online
              />
              <div className="text-left">
                <p className="text-xs font-semibold leading-none">
                  {profile.nickname}
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--sora-text-muted)] leading-none">
                  {deviceLabel}
                </p>
              </div>
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl space-y-12 px-4 pb-20 pt-6 sm:px-6">
        {/* Hero */}
        <section className="sora-glass relative overflow-hidden rounded-3xl p-6 sm:p-10">
          <div className="max-w-2xl space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-400">
              <Zap className="h-3.5 w-3.5" />
              Zero-Signup Cloud Vault + Direct WebRTC P2P
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
              Drop it into the sky.{" "}
              <span className="bg-gradient-to-r from-sky-400 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
                Catch it on any screen.
              </span>
            </h1>

            <p className="text-sm leading-relaxed text-[var(--sora-text-muted)] sm:text-base">
              Open a live Sky lobby in one click. Beam massive folders peer-to-peer
              over LAN, drop persistent files into Cloudflare R2, or seal a room
              with client-side AES-GCM-256 encryption.
            </p>

            {/* Primary Actions */}
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-sky-400 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/25 hover:bg-sky-300 transition"
              >
                <Plus className="h-4 w-4" />
                Create a Sky
              </button>

              <form
                onSubmit={handleJoinSubmit}
                className="flex flex-1 max-w-xs items-center gap-1.5 rounded-2xl border border-[var(--sora-border)] bg-black/25 p-1.5 focus-within:border-sky-400 transition"
              >
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter Sky code (SORA-42X)"
                  className="font-mono-sora w-full bg-transparent px-2.5 py-1.5 text-xs font-semibold uppercase outline-none placeholder:normal-case placeholder:font-sans placeholder:text-[var(--sora-text-muted)]"
                />
                <button
                  type="submit"
                  aria-label="Join Sky"
                  className="rounded-xl bg-white/10 p-2 text-sky-400 hover:bg-sky-400 hover:text-slate-950 transition"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <Link
                href="/my-sky"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--sora-border)] px-4 py-3 text-xs font-semibold hover:bg-white/5 transition"
              >
                <Smartphone className="h-4 w-4 text-amber-400" />
                My Sky Bridge
              </Link>
            </div>
          </div>

          {/* Feature Pills */}
          <div className="mt-8 grid grid-cols-1 gap-3 border-t border-[var(--sora-border)] pt-6 sm:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <Cloud className="mt-0.5 h-4 w-4 text-sky-400 shrink-0" />
              <div>
                <p className="text-xs font-bold">Resumable Cloud Vault</p>
                <p className="text-[11px] text-[var(--sora-text-muted)]">
                  Direct browser → R2 multipart uploads with IndexedDB resume
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Zap className="mt-0.5 h-4 w-4 text-amber-400 shrink-0" />
              <div>
                <p className="text-xs font-bold">Direct P2P Turbo Lane</p>
                <p className="text-[11px] text-[var(--sora-text-muted)]">
                  LAN-aware WebRTC DataChannels with backpressure streaming
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 text-violet-400 shrink-0" />
              <div>
                <p className="text-xs font-bold">Fūin (封印) & Zero-Knowledge</p>
                <p className="text-[11px] text-[var(--sora-text-muted)]">
                  Burn-after-download & optional client-side AES-GCM-256
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Bookmarked Skies */}
        {profile && profile.bookmarkedRoomCodes.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-amber-400" />
              Bookmarked Skies
            </h2>
            <div className="flex flex-wrap gap-2">
              {profile.bookmarkedRoomCodes.map((code) => (
                <Link
                  key={code}
                  href={`/r/${code}`}
                  className="sora-card font-mono-sora rounded-xl px-3.5 py-2 text-xs font-semibold text-sky-400 hover:border-sky-400/50 transition"
                >
                  {code}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Public Directory */}
        <PublicSkyDirectory />
      </main>

      <CreateSkyModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
      />
    </div>
  );
}
