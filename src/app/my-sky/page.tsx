"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  RefreshCw,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { useIdentity } from "@/components/providers/IdentityProvider";
import { useNotifications } from "@/components/providers/NotificationProvider";
import { getClientEnv } from "@/lib/env";

export default function MySkyPage() {
  const router = useRouter();
  const { profile, deviceLabel, getIdToken, firebaseConfigured } = useIdentity();
  const { notify } = useNotifications();

  const [creating, setCreating] = useState(false);
  const [pairingUrl, setPairingUrl] = useState<string | null>(null);
  const [pairingExpiresAt, setPairingExpiresAt] = useState<number | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);

  const mySkyCode = profile?.mySkyRoomCode ?? null;

  const ensureMySky = async () => {
    if (!profile) return;
    setCreating(true);
    try {
      const idToken = await getIdToken();
      const res = await fetch("/api/rooms/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          name: `${profile.nickname}'s My Sky`,
          description: "Personal cross-device bridge",
          tags: ["General"],
          visibility: "personal",
          expiryPreset: "never",
          isPasswordProtected: false,
          authSalt: null,
          authKey: null,
          isE2EE: false,
          encSalt: null,
          requireApproval: false,
          nickname: profile.nickname,
          avatarType: profile.avatarType,
          avatarValue: profile.avatarValue,
          accentColor: profile.accentColor,
          deviceLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to initialize My Sky");
      router.push(`/r/${data.room.code}`);
    } catch (err) {
      notify({
        title: "Could not initialize My Sky",
        message: err instanceof Error ? err.message : "Unknown error",
        variant: "warning",
      });
    } finally {
      setCreating(false);
    }
  };

  const generatePairingQr = async () => {
    if (!mySkyCode) return;
    setLoadingQr(true);
    try {
      const idToken = await getIdToken();
      const res = await fetch("/api/rooms/my-sky-token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ roomCode: mySkyCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate QR");
      const base =
        typeof window !== "undefined"
          ? window.location.origin
          : getClientEnv().NEXT_PUBLIC_APP_URL;
      setPairingUrl(`${base}/r/${mySkyCode}?pair=${encodeURIComponent(data.token)}`);
      setPairingExpiresAt(data.expiresAt);
    } catch (err) {
      notify({
        title: "Pairing QR failed",
        message: err instanceof Error ? err.message : "Unknown error",
        variant: "warning",
      });
    } finally {
      setLoadingQr(false);
    }
  };

  useEffect(() => {
    if (mySkyCode && firebaseConfigured && !pairingUrl) {
      generatePairingQr().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mySkyCode, firebaseConfigured]);

  return (
    <div className="mx-auto min-h-screen max-w-3xl px-4 py-10 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sora-text-muted)] hover:text-[var(--sora-text)] transition"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Sora Hub
      </Link>

      <div className="sora-glass mt-6 rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/15 border border-amber-400/30">
            <Smartphone className="h-5 w-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              My Sky — Personal Bridge
            </h1>
            <p className="mt-1 text-xs text-[var(--sora-text-muted)]">
              Your permanent private vault across phone, tablet, and desktop. Scan
              once to pair any device without typing room codes.
            </p>
          </div>
        </div>

        {!mySkyCode ? (
          <div className="rounded-2xl border border-[var(--sora-border)] bg-black/20 p-6 text-center space-y-4">
            <p className="text-sm font-medium">
              You haven&apos;t activated your Personal Sky yet.
            </p>
            <button
              type="button"
              disabled={creating || !firebaseConfigured}
              onClick={ensureMySky}
              className="inline-flex items-center gap-2 rounded-2xl bg-sky-400 px-6 py-3 text-sm font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-60 transition"
            >
              <Sparkles className="h-4 w-4" />
              {creating ? "Creating My Sky..." : "Activate My Sky"}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 items-center">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--sora-border)] bg-white p-5">
              {pairingUrl ? (
                <QRCodeSVG value={pairingUrl} size={184} level="M" />
              ) : (
                <div className="flex h-44 w-44 items-center justify-center text-xs text-slate-500">
                  {loadingQr ? "Generating QR..." : "Tap refresh for QR"}
                </div>
              )}
              <p className="mt-3 text-[11px] font-medium text-slate-600">
                {pairingExpiresAt
                  ? "Pairing link valid for 15 minutes"
                  : "Scan with your phone camera"}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-[var(--sora-text-muted)]">
                  Personal Sky Code
                </p>
                <p className="font-mono-sora mt-1 text-2xl font-bold text-sky-400">
                  {mySkyCode}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/r/${mySkyCode}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-300 transition"
                >
                  Open My Sky
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={generatePairingQr}
                  disabled={loadingQr}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sora-border)] px-3.5 py-2.5 text-xs font-semibold hover:bg-white/5 transition"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh QR
                </button>
                {pairingUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(pairingUrl);
                      notify({
                        title: "Pairing link copied",
                        variant: "success",
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sora-border)] px-3.5 py-2.5 text-xs font-semibold hover:bg-white/5 transition"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
