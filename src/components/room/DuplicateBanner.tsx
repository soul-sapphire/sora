"use client";

import React from "react";
import { AlertCircle, ArrowRight, Pin, Upload } from "lucide-react";
import { formatRelativeTime } from "@/lib/utils/format";
import type { SoraFile } from "@/lib/types/sora";

export interface DuplicateMatch {
  id: string;
  newFile: File;
  existingFile: SoraFile;
  onJump: () => void;
  onRepin: () => void;
  onUploadAnyway: () => void;
  onDismiss: () => void;
}

export function DuplicateBanner({ matches }: { matches: DuplicateMatch[] }) {
  if (matches.length === 0) return null;

  return (
    <div className="space-y-2">
      {matches.map((m) => (
        <div
          key={m.id}
          className="sora-card flex flex-col gap-3 rounded-2xl border-amber-400/40 bg-amber-400/10 p-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 text-amber-400 shrink-0" />
            <div>
              <p className="text-xs font-bold text-amber-200">
                Duplicate detected: {m.newFile.name}
              </p>
              <p className="text-[11px] text-[var(--sora-text-muted)]">
                Already dropped by {m.existingFile.senderName}{" "}
                {formatRelativeTime(m.existingFile.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={m.onJump}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white/15 transition"
            >
              Jump to File
              <ArrowRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={m.onRepin}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-400/30 transition"
            >
              <Pin className="h-3 w-3" />
              Re-pin Existing
            </button>
            <button
              type="button"
              onClick={m.onUploadAnyway}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-300 transition"
            >
              <Upload className="h-3 w-3" />
              Upload Anyway
            </button>
            <button
              type="button"
              onClick={m.onDismiss}
              className="px-2 py-1 text-[11px] text-[var(--sora-text-muted)] hover:text-[var(--sora-text)]"
            >
              Skip
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
