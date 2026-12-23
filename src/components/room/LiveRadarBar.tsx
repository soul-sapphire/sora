"use client";

import React from "react";
import { Radio, Wifi, Zap } from "lucide-react";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import { formatSpeed } from "@/lib/utils/format";
import type { SoraPresence } from "@/lib/types/sora";

interface LiveRadarBarProps {
  members: SoraPresence[];
  myUid: string;
  onSelectP2PTarget?: (uid: string) => void;
  selectedP2PTarget?: string | null;
}

export function LiveRadarBar({
  members,
  myUid,
  onSelectP2PTarget,
  selectedP2PTarget,
}: LiveRadarBarProps) {
  const activeTransfers = members.filter((m) => m.activeTransfer !== null);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
      <div className="sora-card rounded-2xl p-3 space-y-2.5">
        <div className="flex items-center gap-3 overflow-x-auto pb-0.5">
          <div className="flex items-center gap-1.5 shrink-0 pr-2 border-r border-[var(--sora-border)]">
            <Radio className="h-3.5 w-3.5 text-sky-400 animate-pulse" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--sora-text-muted)]">
              Live Radar
            </span>
          </div>

          {members.length === 0 ? (
            <span className="text-xs text-[var(--sora-text-muted)]">
              Connecting radar...
            </span>
          ) : (
            <div className="flex items-center gap-2">
              {members.map((m) => {
                const isMe = m.uid === myUid;
                const isSelected = selectedP2PTarget === m.uid;
                return (
                  <button
                    key={m.uid}
                    type="button"
                    disabled={isMe || !onSelectP2PTarget}
                    onClick={() => !isMe && onSelectP2PTarget?.(m.uid)}
                    title={
                      isMe
                        ? "You"
                        : "Click to target for Direct P2P Turbo transfer"
                    }
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition shrink-0 ${
                      isSelected
                        ? "border-amber-400 bg-amber-400/15"
                        : "border-[var(--sora-border)] bg-black/15 hover:bg-white/5"
                    } ${isMe ? "cursor-default" : "cursor-pointer"}`}
                  >
                    <AvatarBadge
                      avatarType={m.avatarType}
                      avatarValue={m.avatarValue}
                      accentColor={m.accentColor}
                      size="xs"
                      online
                    />
                    <div>
                      <p className="text-xs font-semibold leading-none flex items-center gap-1">
                        {m.nickname}
                        {isMe && (
                          <span className="text-[10px] text-sky-400">(You)</span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[var(--sora-text-muted)] leading-none flex items-center gap-1">
                        {m.deviceLabel}
                        {m.localCandidateSubnet && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1 py-0.2 text-[9px] font-bold text-emerald-300">
                            <Wifi className="h-2.5 w-2.5" />
                            LAN
                          </span>
                        )}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Transfer Beams */}
        {activeTransfers.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {activeTransfers.map((m) => {
              const tx = m.activeTransfer!;
              return (
                <div
                  key={`beam-${m.uid}`}
                  className="relative overflow-hidden rounded-xl border border-sky-400/30 bg-sky-400/5 px-3 py-2"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold truncate flex items-center gap-1.5">
                      <Zap className="h-3 w-3 text-sky-400 shrink-0" />
                      {m.nickname} {tx.direction === "up" ? "beaming" : "catching"}{" "}
                      <span className="text-sky-300 truncate">{tx.fileName}</span>
                    </span>
                    <span className="font-mono-sora text-[10px] text-[var(--sora-text-muted)] shrink-0 ml-2">
                      {Math.round(tx.progress)}% · {formatSpeed(tx.speedBps)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="sora-beam-shimmer h-full rounded-full bg-sky-400 transition-all duration-200"
                      style={{ width: `${Math.min(100, Math.max(4, tx.progress))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
