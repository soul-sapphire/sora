"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Globe, Lock, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useIdentity } from "@/components/providers/IdentityProvider";
import { useNotifications } from "@/components/providers/NotificationProvider";
import {
  deriveAuthKey,
  deriveE2EEKey,
  exportE2EEKeyToSession,
  generateSalt,
} from "@/lib/crypto/password";
import {
  ROOM_TAGS,
  type ExpiryPreset,
  type RoomVisibility,
} from "@/lib/types/sora";

interface CreateSkyModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreateSkyModal({ open, onClose }: CreateSkyModalProps) {
  const router = useRouter();
  const { profile, authError, deviceLabel, getIdToken } = useIdentity();
  const { notify } = useNotifications();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<RoomVisibility>("private");
  const [selectedTags, setSelectedTags] = useState<string[]>(["General"]);
  const [expiryPreset, setExpiryPreset] = useState<ExpiryPreset>("24h");
  const [isPasswordProtected, setIsPasswordProtected] = useState(false);
  const [password, setPassword] = useState("");
  const [isE2EE, setIsE2EE] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);
  const [creating, setCreating] = useState(false);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 3)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      notify({
        title: "Pilot session not ready",
        message:
          authError ||
          "Could not sign in anonymously. Enable Anonymous Auth in Firebase Console → Authentication → Sign-in method.",
        variant: "warning",
      });
      return;
    }
    if (isPasswordProtected && password.length < 4) {
      notify({
        title: "Password too short",
        message: "Use at least 4 characters to seal this Sky.",
        variant: "warning",
      });
      return;
    }

    setCreating(true);
    try {
      const idToken = await getIdToken();
      let authSalt: string | null = null;
      let authKey: string | null = null;
      let encSalt: string | null = null;
      let e2eeCryptoKey: CryptoKey | null = null;

      if (isPasswordProtected) {
        authSalt = generateSalt(16);
        authKey = await deriveAuthKey(password, authSalt);
        if (isE2EE) {
          encSalt = generateSalt(16);
          e2eeCryptoKey = await deriveE2EEKey(password, encSalt);
        }
      }

      const res = await fetch("/api/rooms/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          name: name.trim() || `${profile.nickname}'s Sky`,
          description: description.trim(),
          tags: selectedTags.length ? selectedTags : ["General"],
          visibility,
          expiryPreset,
          isPasswordProtected,
          authSalt,
          authKey,
          isE2EE: isPasswordProtected && isE2EE,
          encSalt,
          requireApproval,
          nickname: profile.nickname,
          avatarType: profile.avatarType,
          avatarValue: profile.avatarValue,
          accentColor: profile.accentColor,
          deviceLabel,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create Sky");
      }

      if (e2eeCryptoKey) {
        await exportE2EEKeyToSession(data.room.code, 1, e2eeCryptoKey);
      }

      onClose();
      router.push(`/r/${data.room.code}`);
    } catch (err) {
      notify({
        title: "Could not open Sky",
        message: err instanceof Error ? err.message : "Unknown error",
        variant: "warning",
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Open a New Sky"
      subtitle="Create a real-time shared vault & P2P lobby"
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--sora-text-muted)]">
            Sky Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            placeholder="e.g. Friday Raid Clips, Design Handoff..."
            className="w-full rounded-xl border border-[var(--sora-border)] bg-black/20 px-3.5 py-2.5 text-sm outline-none focus:border-sky-400 transition"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--sora-text-muted)]">
            Description (optional)
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={240}
            placeholder="What's being dropped here?"
            className="w-full rounded-xl border border-[var(--sora-border)] bg-black/20 px-3.5 py-2 text-sm outline-none focus:border-sky-400 transition"
          />
        </div>

        {/* Visibility */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setVisibility("private")}
            className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition ${
              visibility === "private"
                ? "border-sky-400 bg-sky-400/10"
                : "border-[var(--sora-border)] hover:bg-white/5"
            }`}
          >
            <Lock className="h-4 w-4 text-sky-400 shrink-0" />
            <div>
              <p className="text-xs font-bold">Private Sky</p>
              <p className="text-[11px] text-[var(--sora-text-muted)]">
                Invite link or code only
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setVisibility("public")}
            className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition ${
              visibility === "public"
                ? "border-sky-400 bg-sky-400/10"
                : "border-[var(--sora-border)] hover:bg-white/5"
            }`}
          >
            <Globe className="h-4 w-4 text-amber-400 shrink-0" />
            <div>
              <p className="text-xs font-bold">Public Sky</p>
              <p className="text-[11px] text-[var(--sora-text-muted)]">
                Listed in Hub directory
              </p>
            </div>
          </button>
        </div>

        {/* Tags & Expiry */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <p className="mb-1.5 text-xs font-medium text-[var(--sora-text-muted)]">
              Tags
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ROOM_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? "bg-sky-400/20 text-sky-300 border border-sky-400/40"
                        : "border border-[var(--sora-border)] text-[var(--sora-text-muted)] hover:bg-white/5"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-[var(--sora-text-muted)]">
              Sky Lifetime
            </p>
            <select
              value={expiryPreset}
              onChange={(e) => setExpiryPreset(e.target.value as ExpiryPreset)}
              className="w-full rounded-xl border border-[var(--sora-border)] bg-slate-900/80 px-3 py-2 text-xs outline-none focus:border-sky-400"
            >
              <option value="1h">1 Hour</option>
              <option value="24h">24 Hours (Default)</option>
              <option value="7d">7 Days</option>
              <option value="never">Never / Pinned</option>
            </select>
          </div>
        </div>

        {/* Security & E2EE */}
        <div className="space-y-2.5 rounded-2xl border border-[var(--sora-border)] bg-black/15 p-3.5">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="flex items-center gap-2 text-xs font-semibold">
              <Lock className="h-3.5 w-3.5 text-amber-400" />
              Seal with Password
            </span>
            <input
              type="checkbox"
              checked={isPasswordProtected}
              onChange={(e) => {
                setIsPasswordProtected(e.target.checked);
                if (!e.target.checked) setIsE2EE(false);
              }}
              className="h-4 w-4 accent-sky-400"
            />
          </label>

          {isPasswordProtected && (
            <div className="space-y-2.5 pt-1">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter Sky password (min 4 chars)"
                required
                className="w-full rounded-xl border border-[var(--sora-border)] bg-black/30 px-3 py-2 text-xs outline-none focus:border-sky-400"
              />

              <label className="flex items-start justify-between gap-3 cursor-pointer rounded-xl border border-violet-400/25 bg-violet-500/10 p-2.5">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 text-violet-400 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-violet-300">
                      Zero-Knowledge E2EE (封印)
                    </p>
                    <p className="text-[11px] text-[var(--sora-text-muted)]">
                      Encrypts file bytes in your browser with AES-GCM-256.
                      Forgotten passwords cannot be recovered.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isE2EE}
                  onChange={(e) => setIsE2EE(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-violet-400"
                />
              </label>
            </div>
          )}

          <label className="flex items-center justify-between gap-3 cursor-pointer pt-1">
            <span className="flex items-center gap-2 text-xs font-medium text-[var(--sora-text-muted)]">
              <UserCheck className="h-3.5 w-3.5 text-sky-400" />
              Require host approval for new entrants
            </span>
            <input
              type="checkbox"
              checked={requireApproval}
              onChange={(e) => setRequireApproval(e.target.checked)}
              className="h-4 w-4 accent-sky-400"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--sora-border)] px-4 py-2 text-xs font-semibold hover:bg-white/5 transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-60 transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {creating ? "Opening Sky..." : "Open Sky"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
