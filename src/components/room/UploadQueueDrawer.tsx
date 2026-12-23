"use client";

import React from "react";
import {
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  X,
  Zap,
  Cloud,
  AlertTriangle,
} from "lucide-react";
import { formatBytes, formatEta, formatSpeed } from "@/lib/utils/format";
import type { TransferMode } from "@/lib/types/sora";

export interface QueuedTransfer {
  id: string;
  file: File;
  mode: TransferMode;
  status: "queued" | "uploading" | "paused" | "completed" | "failed" | "cancelled";
  loadedBytes: number;
  totalBytes: number;
  speedBps: number;
  error?: string;
  relativePath: string | null;
  folderBatchId: string | null;
  folderRootName: string | null;
  bountyId: string | null;
}

interface UploadQueueDrawerProps {
  items: QueuedTransfer[];
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onClearCompleted: () => void;
}

export function UploadQueueDrawer({
  items,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onClearCompleted,
}: UploadQueueDrawerProps) {
  if (items.length === 0) return null;

  const activeCount = items.filter(
    (i) => i.status === "uploading" || i.status === "queued"
  ).length;

  return (
    <div className="fixed bottom-4 left-4 z-40 w-[calc(100vw-2rem)] max-w-sm">
      <div className="sora-glass rounded-2xl p-3.5 shadow-2xl">
        <div className="mb-2.5 flex items-center justify-between">
          <p className="text-xs font-bold">
            Transfer Queue{" "}
            <span className="font-mono-sora text-sky-400">
              ({activeCount} active)
            </span>
          </p>
          <button
            type="button"
            onClick={onClearCompleted}
            className="text-[11px] font-medium text-[var(--sora-text-muted)] hover:text-[var(--sora-text)] transition"
          >
            Clear finished
          </button>
        </div>

        <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
          {items.map((item) => {
            const pct =
              item.totalBytes > 0
                ? Math.min(100, Math.round((item.loadedBytes / item.totalBytes) * 100))
                : 0;
            const remaining = Math.max(0, item.totalBytes - item.loadedBytes);

            return (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--sora-border)] bg-black/20 p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {item.mode === "p2p" ? (
                      <Zap className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <Cloud className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    )}
                    <span className="truncate text-xs font-semibold">
                      {item.file.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.status === "uploading" && item.mode === "cloud" && (
                      <button
                        type="button"
                        aria-label="Pause upload"
                        onClick={() => onPause(item.id)}
                        className="rounded-lg p-1 hover:bg-white/10"
                      >
                        <Pause className="h-3 w-3" />
                      </button>
                    )}
                    {item.status === "paused" && (
                      <button
                        type="button"
                        aria-label="Resume upload"
                        onClick={() => onResume(item.id)}
                        className="rounded-lg p-1 text-sky-400 hover:bg-white/10"
                      >
                        <Play className="h-3 w-3" />
                      </button>
                    )}
                    {item.status === "failed" && (
                      <button
                        type="button"
                        aria-label="Retry upload"
                        onClick={() => onRetry(item.id)}
                        className="rounded-lg p-1 text-amber-400 hover:bg-white/10"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                    {item.status !== "completed" ? (
                      <button
                        type="button"
                        aria-label="Cancel transfer"
                        onClick={() => onCancel(item.id)}
                        className="rounded-lg p-1 text-rose-400 hover:bg-white/10"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                  </div>
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[10px] text-[var(--sora-text-muted)] font-mono-sora">
                  <span>
                    {formatBytes(item.loadedBytes)} / {formatBytes(item.totalBytes)}
                  </span>
                  {item.status === "uploading" && (
                    <span>
                      {pct}% · {formatSpeed(item.speedBps)} · ETA{" "}
                      {formatEta(remaining, item.speedBps)}
                    </span>
                  )}
                  {item.status === "paused" && (
                    <span className="text-amber-300">Paused ({pct}%)</span>
                  )}
                  {item.status === "failed" && (
                    <span className="text-rose-400 flex items-center gap-1">
                      <AlertTriangle className="h-2.5 w-2.5" />
                      Failed
                    </span>
                  )}
                  {item.status === "completed" && (
                    <span className="text-emerald-400">Landed</span>
                  )}
                </div>

                {item.status !== "completed" && (
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        item.status === "failed"
                          ? "bg-rose-500"
                          : item.status === "paused"
                          ? "bg-amber-400"
                          : "bg-sky-400"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
                {item.error && (
                  <p className="mt-1 text-[10px] text-rose-400 line-clamp-1">
                    {item.error}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export { Trash2 };
