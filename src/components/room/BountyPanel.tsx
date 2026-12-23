"use client";

import React, { useRef } from "react";
import { CheckCircle2, PlusCircle, Upload } from "lucide-react";
import type { SoraBounty } from "@/lib/types/sora";

interface BountyPanelProps {
  bounties: SoraBounty[];
  onFulfill: (bountyId: string, files: FileList) => void;
  onJumpToFile: (fileId: string) => void;
}

export function BountyPanel({
  bounties,
  onFulfill,
  onJumpToFile,
}: BountyPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const targetBountyRef = useRef<string | null>(null);

  if (bounties.length === 0) return null;

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--sora-text-muted)]">
        <PlusCircle className="h-3.5 w-3.5 text-violet-400" />
        File Requests (Bounties)
      </div>

      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length && targetBountyRef.current) {
            onFulfill(targetBountyRef.current, e.target.files);
          }
          e.target.value = "";
        }}
      />

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {bounties.map((b) => (
          <div
            key={b.id}
            onDragOver={(e) => {
              if (b.status === "open") e.preventDefault();
            }}
            onDrop={(e) => {
              if (b.status !== "open") return;
              e.preventDefault();
              e.stopPropagation();
              if (e.dataTransfer.files?.length) {
                onFulfill(b.id, e.dataTransfer.files);
              }
            }}
            className={`sora-card rounded-2xl p-3.5 transition ${
              b.status === "open"
                ? "border-violet-400/35 hover:border-violet-400/70"
                : "opacity-75"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold">{b.title}</p>
                {b.notes && (
                  <p className="mt-0.5 text-[11px] text-[var(--sora-text-muted)]">
                    {b.notes}
                  </p>
                )}
                <p className="mt-1 text-[10px] text-[var(--sora-text-muted)]">
                  Requested by {b.requestedByName}
                </p>
              </div>

              {b.status === "open" ? (
                <button
                  type="button"
                  onClick={() => {
                    targetBountyRef.current = b.id;
                    inputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-violet-500/20 border border-violet-400/30 px-2.5 py-1.5 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/30 transition shrink-0"
                >
                  <Upload className="h-3 w-3" />
                  Fulfill
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => b.fulfilledFileId && onJumpToFile(b.fulfilledFileId)}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 shrink-0"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  View
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
