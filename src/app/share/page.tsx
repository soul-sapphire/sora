"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Send, Smartphone, UploadCloud } from "lucide-react";
import { doc, setDoc } from "firebase/firestore";
import { useIdentity } from "@/components/providers/IdentityProvider";
import { useNotifications } from "@/components/providers/NotificationProvider";
import { getFirestoreDb } from "@/lib/firebase/client";
import { computeFileFingerprint } from "@/lib/crypto/hash-client";
import { runCloudUpload } from "@/lib/transfer/cloud-engine";
import {
  clearStagedShare,
  getLatestStagedShare,
  type StagedSharePayload,
} from "@/lib/transfer/resume-store";
import { formatBytes } from "@/lib/utils/format";
import { normalizeRoomCode } from "@/lib/utils/room-code";

export default function ShareTargetPage() {
  const router = useRouter();
  const { profile, deviceLabel, getIdToken } = useIdentity();
  const { notify } = useNotifications();

  const [staged, setStaged] = useState<StagedSharePayload | null>(null);
  const [targetRoom, setTargetRoom] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    getLatestStagedShare()
      .then((payload) => setStaged(payload))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!targetRoom && profile?.mySkyRoomCode) {
      setTargetRoom(profile.mySkyRoomCode);
    } else if (!targetRoom && profile?.bookmarkedRoomCodes[0]) {
      setTargetRoom(profile.bookmarkedRoomCodes[0]);
    }
  }, [profile, targetRoom]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeRoomCode(targetRoom);
    if (!code || !profile || !staged) return;

    setSending(true);
    try {
      const idToken = await getIdToken();

      // Join room if needed
      await fetch("/api/rooms/join", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          roomCode: code,
          nickname: profile.nickname,
          avatarType: profile.avatarType,
          avatarValue: profile.avatarValue,
          accentColor: profile.accentColor,
          deviceLabel,
        }),
      });

      for (const f of staged.files) {
        const fileObj = new File([f.blob], f.name, { type: f.type });
        const hash = await computeFileFingerprint(fileObj);
        const fileId = `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const controller = new AbortController();

        await runCloudUpload({
          roomCode: code,
          fileId,
          file: fileObj,
          relativePath: null,
          folderBatchId: null,
          folderRootName: null,
          contentHash: hash,
          idToken,
          sender: {
            uid: profile.uid,
            name: profile.nickname,
            avatar: profile.avatarValue,
            accent: profile.accentColor,
            device: deviceLabel,
          },
          e2eeKey: null,
          keyVersion: null,
          expiresAt: null,
          maxDownloads: null,
          bountyId: null,
          signal: controller.signal,
          onProgress: () => {},
        });
      }

      const sharedText = [staged.title, staged.text, staged.url]
        .filter(Boolean)
        .join("\n")
        .trim();

      if (sharedText) {
        const db = getFirestoreDb();
        const noteId = `note-${Date.now()}`;
        await setDoc(doc(db, "rooms", code, "scratchpad", noteId), {
          id: noteId,
          kind: staged.url && !staged.text ? "link" : "text",
          language: null,
          content: sharedText,
          authorUid: profile.uid,
          authorName: profile.nickname,
          authorAccent: profile.accentColor,
          authorDevice: deviceLabel,
          pinned: false,
          createdAt: Date.now(),
        });
      }

      await clearStagedShare(staged.id);
      notify({ title: `Shared to ${code}`, variant: "success" });
      router.push(`/r/${code}`);
    } catch (err) {
      notify({
        title: "Share failed",
        message: err instanceof Error ? err.message : "Unknown error",
        variant: "warning",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-lg px-4 py-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sora-text-muted)] hover:text-[var(--sora-text)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Sora Hub
      </Link>

      <div className="sora-glass mt-6 rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-400">
            <UploadCloud className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold">Drop into a Sky</h1>
            <p className="text-xs text-[var(--sora-text-muted)]">
              PWA Share Sheet Receiver
            </p>
          </div>
        </div>

        {!staged ? (
          <div className="rounded-2xl border border-[var(--sora-border)] bg-black/20 p-6 text-center text-xs text-[var(--sora-text-muted)]">
            No staged share payload found. Share a file or link from your
            device&apos;s Share Sheet to send it directly into Sora.
          </div>
        ) : (
          <form onSubmit={handleSend} className="space-y-4">
            <div className="rounded-2xl border border-[var(--sora-border)] bg-black/20 p-3.5 space-y-1.5">
              {staged.files.map((f, idx) => (
                <p key={idx} className="text-xs font-semibold truncate">
                  📎 {f.name}{" "}
                  <span className="font-mono-sora text-[var(--sora-text-muted)]">
                    ({formatBytes(f.size)})
                  </span>
                </p>
              ))}
              {(staged.title || staged.text || staged.url) && (
                <p className="text-xs text-[var(--sora-text-muted)] break-all">
                  {[staged.title, staged.text, staged.url]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--sora-text-muted)]">
                Destination Sky Code
              </label>
              <input
                type="text"
                required
                value={targetRoom}
                onChange={(e) => setTargetRoom(e.target.value.toUpperCase())}
                placeholder="SORA-42X"
                className="font-mono-sora w-full rounded-xl border border-[var(--sora-border)] bg-black/30 px-3.5 py-2.5 text-sm uppercase outline-none focus:border-sky-400"
              />
              {profile?.mySkyRoomCode && (
                <button
                  type="button"
                  onClick={() => setTargetRoom(profile.mySkyRoomCode!)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:underline"
                >
                  <Smartphone className="h-3 w-3" />
                  Use My Sky ({profile.mySkyRoomCode})
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? "Sending to Sky..." : "Send Now"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
