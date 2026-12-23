"use client";

import React, { useState } from "react";
import { Lock, ShieldCheck, Clock } from "lucide-react";

interface PasswordGateModalProps {
  roomCode: string;
  roomName: string;
  isPasswordProtected: boolean;
  isE2EE: boolean;
  requiresApproval: boolean;
  errorMsg: string | null;
  submitting: boolean;
  onUnlock: (password: string) => Promise<void>;
}

export function PasswordGateModal({
  roomCode,
  roomName,
  isPasswordProtected,
  isE2EE,
  requiresApproval,
  errorMsg,
  submitting,
  onUnlock,
}: PasswordGateModalProps) {
  const [password, setPassword] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUnlock(password);
  };

  return (
    <div className="flex min-h-[75vh] items-center justify-center px-4">
      <div className="sora-glass w-full max-w-md rounded-3xl p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
              isE2EE
                ? "bg-violet-500/20 text-violet-300 border border-violet-400/30"
                : requiresApproval
                ? "bg-sky-400/20 text-sky-300 border border-sky-400/30"
                : "bg-amber-500/20 text-amber-300 border border-amber-400/30"
            }`}
          >
            {requiresApproval ? (
              <Clock className="h-5 w-5" />
            ) : isE2EE ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </div>
          <div>
            <span className="font-mono-sora text-xs font-semibold text-sky-400">
              {roomCode}
            </span>
            <h1 className="text-lg font-bold">{roomName}</h1>
          </div>
        </div>

        {requiresApproval ? (
          <div className="mt-5 space-y-2 rounded-2xl border border-sky-400/25 bg-sky-400/10 p-4">
            <p className="text-sm font-semibold text-sky-300">
              Waiting for Host Approval
            </p>
            <p className="text-xs text-[var(--sora-text-muted)]">
              The host of this Sky has enabled entrance approval. Stay on this
              page — you&apos;ll enter automatically as soon as they approve you.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {isPasswordProtected && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--sora-text-muted)]">
                  Enter Sky Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoFocus
                  placeholder="Password to unseal..."
                  className="w-full rounded-xl border border-[var(--sora-border)] bg-black/30 px-3.5 py-2.5 text-sm outline-none focus:border-sky-400 transition"
                />
              </div>
            )}

            {isE2EE && (
              <p className="rounded-xl border border-violet-400/25 bg-violet-500/10 p-3 text-[11px] text-violet-200">
                Zero-Knowledge E2EE is active. Your password derives the
                decryption key locally in your browser and is never sent to Sora.
              </p>
            )}

            {errorMsg && (
              <p className="text-xs font-medium text-rose-400">{errorMsg}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-sky-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-60 transition"
            >
              {submitting ? "Verifying..." : "Enter Sky"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
