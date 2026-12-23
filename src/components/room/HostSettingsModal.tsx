"use client";

import React, { useState } from "react";
import { Check, KeyRound, ShieldAlert, Trash2, UserX, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useIdentity } from "@/components/providers/IdentityProvider";
import { useNotifications } from "@/components/providers/NotificationProvider";
import {
  deriveAuthKey,
  deriveE2EEKey,
  exportE2EEKeyToSession,
  generateSalt,
} from "@/lib/crypto/password";
import type { RoomRules, SoraMember, SoraRoom } from "@/lib/types/sora";

interface HostSettingsModalProps {
  open: boolean;
  onClose: () => void;
  room: SoraRoom;
  members: SoraMember[];
  onUpdateRules: (rules: RoomRules) => Promise<void>;
  onApproveMember: (uid: string, approve: boolean) => Promise<void>;
  onKickMember: (uid: string) => Promise<void>;
}

export function HostSettingsModal({
  open,
  onClose,
  room,
  members,
  onUpdateRules,
  onApproveMember,
  onKickMember,
}: HostSettingsModalProps) {
  const { getIdToken } = useIdentity();
  const { notify } = useNotifications();

  const [newPassword, setNewPassword] = useState("");
  const [wipeEncrypted, setWipeEncrypted] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [wiping, setWiping] = useState(false);

  const pendingMembers = members.filter((m) => m.status === "pending");
  const activeMembers = members.filter(
    (m) => m.status === "approved" && m.role !== "host"
  );

  const toggleRule = async (key: keyof RoomRules) => {
    await onUpdateRules({
      ...room.rules,
      [key]: !room.rules[key],
    });
  };

  const handleRotatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 4) return;
    setRotating(true);
    try {
      const idToken = await getIdToken();
      const authSalt = generateSalt(16);
      const authKey = await deriveAuthKey(newPassword, authSalt);
      const encSalt = room.isE2EE ? generateSalt(16) : null;

      const res = await fetch("/api/rooms/rotate-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          roomCode: room.code,
          isPasswordProtected: true,
          authSalt,
          authKey,
          isE2EE: room.isE2EE,
          encSalt,
          wipeEncryptedFiles: wipeEncrypted,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to rotate password");

      if (room.isE2EE && encSalt) {
        const key = await deriveE2EEKey(newPassword, encSalt);
        await exportE2EEKeyToSession(room.code, data.keyVersion, key);
      }

      setNewPassword("");
      notify({
        title: `Password rotated (v${data.keyVersion})`,
        variant: "success",
      });
    } catch (err) {
      notify({
        title: "Rotation failed",
        message: err instanceof Error ? err.message : "Unknown error",
        variant: "warning",
      });
    } finally {
      setRotating(false);
    }
  };

  const handleWipeRoom = async () => {
    if (!confirm("Wipe all uploaded files from this Sky? This cannot be undone.")) {
      return;
    }
    setWiping(true);
    try {
      const idToken = await getIdToken();
      const res = await fetch("/api/rooms/wipe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          roomCode: room.code,
          clearScratchpad: false,
          clearBounties: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Wipe failed");
      notify({
        title: "Sky contents wiped",
        message: `${data.deletedR2Count} objects removed from storage.`,
        variant: "burn",
      });
      onClose();
    } catch (err) {
      notify({
        title: "Wipe failed",
        message: err instanceof Error ? err.message : "Unknown error",
        variant: "warning",
      });
    } finally {
      setWiping(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Host Controls"
      subtitle={`Manage lobby rules, members & security for ${room.code}`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        {/* Lobby Rules */}
        <div className="space-y-2 rounded-2xl border border-[var(--sora-border)] bg-black/20 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--sora-text-muted)]">
            Lobby Rules
          </p>
          {(
            [
              ["allowUpload", "Anyone can drop files"],
              ["viewOnly", "View-only mode (blocks member uploads & notes)"],
              ["requireApproval", "Require host approval for new entrants"],
              ["locked", "Lock Sky (block all new entrants)"],
            ] as [keyof RoomRules, string][]
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-3 py-1 cursor-pointer text-xs"
            >
              <span>{label}</span>
              <input
                type="checkbox"
                checked={room.rules[key]}
                onChange={() => toggleRule(key)}
                className="h-4 w-4 accent-sky-400"
              />
            </label>
          ))}
        </div>

        {/* Approval Queue */}
        {pendingMembers.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-sky-400/30 bg-sky-400/10 p-4">
            <p className="text-xs font-bold text-sky-300">
              Pending Approval ({pendingMembers.length})
            </p>
            {pendingMembers.map((m) => (
              <div
                key={m.uid}
                className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-3 py-2 text-xs"
              >
                <span>
                  {m.nickname}{" "}
                  <span className="text-[var(--sora-text-muted)]">
                    ({m.deviceLabel})
                  </span>
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onApproveMember(m.uid, true)}
                    className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveMember(m.uid, false)}
                    className="rounded-lg bg-rose-500/20 p-1.5 text-rose-300 hover:bg-rose-500/30"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Active Members */}
        {activeMembers.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-[var(--sora-border)] bg-black/20 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--sora-text-muted)]">
              Members ({activeMembers.length})
            </p>
            <div className="max-h-36 space-y-1.5 overflow-y-auto">
              {activeMembers.map((m) => (
                <div
                  key={m.uid}
                  className="flex items-center justify-between text-xs py-1"
                >
                  <span>
                    {m.nickname}{" "}
                    <span className="text-[var(--sora-text-muted)]">
                      · {m.deviceLabel}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onKickMember(m.uid)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-rose-400 hover:bg-rose-500/15"
                  >
                    <UserX className="h-3 w-3" />
                    Kick
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Rotate Password */}
        <form
          onSubmit={handleRotatePassword}
          className="space-y-2.5 rounded-2xl border border-[var(--sora-border)] bg-black/20 p-4"
        >
          <p className="text-xs font-bold flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5 text-amber-400" />
            Rotate Sky Password (Current v{room.keyVersion})
          </p>
          {room.isE2EE && (
            <p className="text-[11px] text-amber-200 flex items-start gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              Previously E2EE-encrypted files remain tied to the prior key.
            </p>
          )}
          <div className="flex gap-2">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 4 chars)"
              className="flex-1 rounded-xl border border-[var(--sora-border)] bg-black/30 px-3 py-1.5 text-xs outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={rotating || newPassword.length < 4}
              className="rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {rotating ? "Rotating..." : "Rotate"}
            </button>
          </div>
          {room.isE2EE && (
            <label className="flex items-center gap-2 text-[11px] text-[var(--sora-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={wipeEncrypted}
                onChange={(e) => setWipeEncrypted(e.target.checked)}
                className="accent-rose-400"
              />
              Wipe prior E2EE-encrypted files on rotation
            </label>
          )}
        </form>

        {/* Danger Zone */}
        <div className="flex items-center justify-between rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4">
          <div>
            <p className="text-xs font-bold text-rose-300">Wipe Sky Vault</p>
            <p className="text-[11px] text-[var(--sora-text-muted)]">
              Deletes all R2 files and marks them wiped
            </p>
          </div>
          <button
            type="button"
            disabled={wiping}
            onClick={handleWipeRoom}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-400 disabled:opacity-60 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {wiping ? "Wiping..." : "Wipe All"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
