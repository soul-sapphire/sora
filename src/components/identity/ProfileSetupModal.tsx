"use client";

import React, { useEffect, useState } from "react";
import { Upload, Sparkles, Check, LogOut } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import { useIdentity } from "@/components/providers/IdentityProvider";
import { useNotifications } from "@/components/providers/NotificationProvider";
import {
  ACCENT_SWATCHES,
  CREST_DESIGNS,
  EMOJI_PRESETS,
  resizeAvatarToWebP,
} from "@/lib/utils/avatars";
import type { AvatarType } from "@/lib/types/sora";

export function ProfileSetupModal() {
  const {
    profile,
    deviceLabel,
    showProfileModal,
    setShowProfileModal,
    updateProfile,
    linkProvider,
    signOutToGuest,
    firebaseConfigured,
  } = useIdentity();
  const { notify } = useNotifications();

  const [nickname, setNickname] = useState("");
  const [avatarType, setAvatarType] = useState<AvatarType>("crest");
  const [avatarValue, setAvatarValue] = useState("crest-1");
  const [accentColor, setAccentColor] = useState("#38BDF8");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile && showProfileModal) {
      setNickname(profile.nickname);
      setAvatarType(profile.avatarType);
      setAvatarValue(profile.avatarValue);
      setAccentColor(profile.accentColor);
    }
  }, [profile, showProfileModal]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        nickname: nickname.trim() || "SoraPilot",
        avatarType,
        avatarValue,
        accentColor,
      });
      setShowProfileModal(false);
      notify({
        title: "Pilot profile updated",
        variant: "success",
      });
    } catch (err) {
      notify({
        title: "Could not save profile",
        message: err instanceof Error ? err.message : "Unknown error",
        variant: "warning",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeAvatarToWebP(file);
      setAvatarType("upload");
      setAvatarValue(dataUrl);
    } catch {
      notify({
        title: "Invalid image",
        message: "Please choose a PNG, JPEG, or WebP image.",
        variant: "warning",
      });
    }
  };

  const handleLink = async (provider: "google" | "github") => {
    try {
      await linkProvider(provider);
      notify({
        title: `Linked with ${provider === "google" ? "Google" : "GitHub"}`,
        message: "Your Skies & My Sky bridge are now synced across devices.",
        variant: "success",
      });
    } catch (err) {
      notify({
        title: "Account link failed",
        message: err instanceof Error ? err.message : "Popup closed or blocked",
        variant: "warning",
      });
    }
  };

  return (
    <Modal
      open={showProfileModal}
      onClose={() => setShowProfileModal(false)}
      title="Pilot Identity"
      subtitle={`Appears on Live Radar · Detected device: ${deviceLabel}`}
    >
      <form onSubmit={handleSave} className="space-y-5">
        <div className="flex items-center gap-4">
          <AvatarBadge
            avatarType={avatarType}
            avatarValue={avatarValue}
            accentColor={accentColor}
            size="lg"
            online
          />
          <div className="flex-1 space-y-1.5">
            <label className="text-xs font-medium text-[var(--sora-text-muted)]">
              Callsign / Nickname
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={32}
              required
              className="w-full rounded-xl border border-[var(--sora-border)] bg-black/20 px-3.5 py-2 text-sm outline-none focus:border-sky-400 transition"
              placeholder="e.g. KazePilot-14"
            />
          </div>
        </div>

        {/* Accent Ring Swatches */}
        <div>
          <p className="mb-2 text-xs font-medium text-[var(--sora-text-muted)]">
            Radar Accent Ring
          </p>
          <div className="flex flex-wrap gap-2">
            {ACCENT_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                aria-label={sw.name}
                onClick={() => setAccentColor(sw.hex)}
                className="flex h-8 w-8 items-center justify-center rounded-full transition hover:scale-110"
                style={{
                  backgroundColor: sw.hex,
                  boxShadow:
                    accentColor === sw.hex
                      ? "0 0 0 2px var(--sora-bg), 0 0 0 4px #ffffff"
                      : "none",
                }}
              >
                {accentColor === sw.hex && (
                  <Check className="h-4 w-4 text-slate-950" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Crest Designs */}
        <div>
          <p className="mb-2 text-xs font-medium text-[var(--sora-text-muted)]">
            Minimalist Crests
          </p>
          <div className="grid grid-cols-6 gap-2">
            {CREST_DESIGNS.map((crest) => {
              const active =
                avatarType === "crest" && avatarValue === crest.id;
              return (
                <button
                  key={crest.id}
                  type="button"
                  title={crest.label}
                  onClick={() => {
                    setAvatarType("crest");
                    setAvatarValue(crest.id);
                  }}
                  className={`flex h-11 items-center justify-center rounded-xl border transition ${
                    active
                      ? "border-sky-400 bg-sky-400/15"
                      : "border-[var(--sora-border)] hover:bg-white/5"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={accentColor}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                  >
                    {crest.paths.map((d, idx) => (
                      <path key={idx} d={d} />
                    ))}
                  </svg>
                </button>
              );
            })}
          </div>
        </div>

        {/* Emoji Badges & Custom Upload */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {EMOJI_PRESETS.map((em) => {
              const active = avatarType === "preset" && avatarValue === em;
              return (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    setAvatarType("preset");
                    setAvatarValue(em);
                  }}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border text-base transition ${
                    active
                      ? "border-sky-400 bg-sky-400/15"
                      : "border-[var(--sora-border)] hover:bg-white/5"
                  }`}
                >
                  {em}
                </button>
              );
            })}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--sora-border)] px-3 py-2 text-xs font-medium hover:bg-white/5 transition">
            <Upload className="h-3.5 w-3.5" />
            Upload Photo
            <input
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              className="hidden"
            />
          </label>
        </div>

        {/* Optional Google / GitHub Linking */}
        {firebaseConfigured && (
          <div className="rounded-2xl border border-[var(--sora-border)] bg-black/15 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                  Sync across devices (Optional)
                </p>
                <p className="text-[11px] text-[var(--sora-text-muted)]">
                  {profile?.authProvider === "anonymous"
                    ? "Link Google or GitHub to keep your My Sky & bookmarks."
                    : `Signed in via ${profile?.authProvider}`}
                </p>
              </div>
              {profile?.authProvider !== "anonymous" ? (
                <button
                  type="button"
                  onClick={signOutToGuest}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--sora-border)] px-2.5 py-1.5 text-xs hover:bg-white/5"
                >
                  <LogOut className="h-3 w-3" /> Guest
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleLink("google")}
                    className="rounded-lg border border-[var(--sora-border)] px-2.5 py-1.5 text-xs font-medium hover:bg-white/5 transition"
                  >
                    Google
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLink("github")}
                    className="rounded-lg border border-[var(--sora-border)] px-2.5 py-1.5 text-xs font-medium hover:bg-white/5 transition"
                  >
                    GitHub
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowProfileModal(false)}
            className="rounded-xl border border-[var(--sora-border)] px-4 py-2 text-xs font-semibold hover:bg-white/5 transition"
          >
            Skip for now
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-sky-400 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-60 transition"
          >
            {saving ? "Saving..." : "Save Identity"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
