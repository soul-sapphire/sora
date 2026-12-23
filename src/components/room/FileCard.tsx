"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Archive,
  Code2,
  Download,
  Eye,
  FileAudio,
  FileText,
  Film,
  Flame,
  Image as ImageIcon,
  Pin,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import {
  formatBytes,
  formatCountdown,
  formatRelativeTime,
} from "@/lib/utils/format";
import type { FileCategory, SoraFile } from "@/lib/types/sora";

const CATEGORY_ICON: Record<FileCategory, React.ReactNode> = {
  image: <ImageIcon className="h-5 w-5 text-sky-400" />,
  video: <Film className="h-5 w-5 text-violet-400" />,
  audio: <FileAudio className="h-5 w-5 text-emerald-400" />,
  pdf: <FileText className="h-5 w-5 text-rose-400" />,
  code: <Code2 className="h-5 w-5 text-amber-400" />,
  archive: <Archive className="h-5 w-5 text-orange-400" />,
  document: <FileText className="h-5 w-5 text-blue-400" />,
  other: <FileText className="h-5 w-5 text-slate-400" />,
};

const QUICK_REACTIONS = ["🔥", "❤️", "✨", "👏"];

interface FileCardProps {
  file: SoraFile;
  myUid: string;
  canDelete: boolean;
  viewMode: "grid" | "list";
  highlighted?: boolean;
  onPreview: (file: SoraFile) => void;
  onDownload: (file: SoraFile) => void;
  onTogglePin: (file: SoraFile) => void;
  onDelete: (file: SoraFile) => void;
  onToggleReaction: (file: SoraFile, emoji: string) => void;
}

export function FileCard({
  file,
  myUid,
  canDelete,
  viewMode,
  highlighted,
  onPreview,
  onDownload,
  onTogglePin,
  onDelete,
  onToggleReaction,
}: FileCardProps) {
  const isWipedOrExpired =
    file.uploadStatus === "wiped" || file.uploadStatus === "expired";
  const remainingBurns =
    file.maxDownloads !== null && file.maxDownloads !== undefined
      ? Math.max(0, file.maxDownloads - (file.downloadCount ?? 0))
      : null;

  if (viewMode === "list") {
    return (
      <div
        id={`file-${file.id}`}
        className={`sora-card flex items-center justify-between gap-3 rounded-2xl px-4 py-3 transition ${
          highlighted ? "ring-2 ring-amber-400" : ""
        } ${isWipedOrExpired ? "opacity-65" : "hover:border-sky-400/40"}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/25 shrink-0">
            {CATEGORY_ICON[file.category]}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold flex items-center gap-1.5">
              {file.pinned && <Pin className="h-3 w-3 text-amber-400 shrink-0" />}
              {file.name}
            </p>
            <p className="text-[11px] text-[var(--sora-text-muted)] font-mono-sora">
              {formatBytes(file.size)} · {file.senderName} ·{" "}
              {formatRelativeTime(file.createdAt)}
              {file.burnRedacted && file.claimedByName && (
                <span className="ml-2 text-rose-400">
                  封印 Claimed &amp; wiped by {file.claimedByName}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isWipedOrExpired && file.uploadStatus === "ready" && (
            <>
              <button
                type="button"
                onClick={() => onPreview(file)}
                aria-label="Preview file"
                className="rounded-xl border border-[var(--sora-border)] p-2 hover:bg-white/5 transition"
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDownload(file)}
                aria-label="Download file"
                className="rounded-xl bg-sky-400/15 border border-sky-400/30 p-2 text-sky-400 hover:bg-sky-400/25 transition"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => onDelete(file)}
              aria-label="Delete file"
              className="rounded-xl p-2 text-rose-400 hover:bg-rose-500/15 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      id={`file-${file.id}`}
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={`sora-card group flex flex-col justify-between rounded-2xl p-4 transition ${
        highlighted ? "ring-2 ring-amber-400" : ""
      } ${isWipedOrExpired ? "opacity-70" : "hover:-translate-y-0.5 hover:border-sky-400/40"}`}
    >
      <div>
        {/* Top Row: Icon + Badges */}
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            disabled={isWipedOrExpired || file.uploadStatus !== "ready"}
            onClick={() => onPreview(file)}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-black/25 border border-[var(--sora-border)] hover:border-sky-400/40 transition"
          >
            {CATEGORY_ICON[file.category]}
          </button>

          <div className="flex flex-wrap items-center justify-end gap-1">
            {file.isEncrypted && (
              <span
                title="E2EE Sealed"
                className="inline-flex items-center gap-0.5 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-300"
              >
                <ShieldCheck className="h-2.5 w-2.5" />
                E2EE
              </span>
            )}
            {(file.expiresAt || remainingBurns !== null) && !isWipedOrExpired && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-400/30 px-2 py-0.5 text-[10px] font-bold text-rose-300 animate-pulse">
                <Flame className="h-2.5 w-2.5" />
                封印
                {remainingBurns !== null ? ` ${remainingBurns} left` : ""}
                {file.expiresAt ? ` · ${formatCountdown(file.expiresAt)}` : ""}
              </span>
            )}
            <button
              type="button"
              aria-label={file.pinned ? "Unpin file" : "Pin file"}
              onClick={() => onTogglePin(file)}
              className={`rounded-lg p-1.5 transition ${
                file.pinned
                  ? "text-amber-400 bg-amber-400/15"
                  : "text-[var(--sora-text-muted)] opacity-0 group-hover:opacity-100 hover:bg-white/5"
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* File Name & Meta */}
        <h3
          className="mt-3 truncate text-sm font-bold"
          title={file.relativePath || file.name}
        >
          {file.name}
        </h3>
        <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--sora-text-muted)] font-mono-sora">
          <span>{formatBytes(file.size)}</span>
          <span>
            {file.downloadCount ?? 0} dl{file.downloadCount === 1 ? "" : "s"}
          </span>
        </div>

        {isWipedOrExpired && (
          <div className="mt-2.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-200">
            {file.burnRedacted && file.claimedByName
              ? `封印 Claimed & wiped by ${file.claimedByName}`
              : file.uploadStatus === "expired"
              ? "Drift timer expired"
              : "Wiped from Sky"}
          </div>
        )}
      </div>

      {/* Footer: Sender + Actions + Reactions */}
      <div className="mt-4 space-y-2.5 border-t border-[var(--sora-border)] pt-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AvatarBadge
              avatarType="crest"
              avatarValue={file.senderAvatar}
              accentColor={file.senderAccent}
              size="xs"
            />
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold leading-none">
                {file.senderName}
              </p>
              <p className="mt-0.5 text-[10px] text-[var(--sora-text-muted)] leading-none">
                {formatRelativeTime(file.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isWipedOrExpired && file.uploadStatus === "ready" && (
              <>
                <button
                  type="button"
                  onClick={() => onPreview(file)}
                  title="Preview"
                  className="rounded-lg border border-[var(--sora-border)] p-1.5 hover:bg-white/5 transition"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(file)}
                  title="Download"
                  className="rounded-lg bg-sky-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-300 transition inline-flex items-center gap-1"
                >
                  <Download className="h-3 w-3" />
                  Get
                </button>
              </>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => onDelete(file)}
                aria-label="Delete file"
                className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Reactions */}
        <div className="flex flex-wrap items-center gap-1">
          {QUICK_REACTIONS.map((emoji) => {
            const uids = file.reactions?.[emoji] ?? [];
            const reacted = uids.includes(myUid);
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => onToggleReaction(file, emoji)}
                className={`rounded-full px-2 py-0.5 text-[10px] transition ${
                  reacted
                    ? "bg-sky-400/20 border border-sky-400/40 text-sky-300"
                    : "border border-[var(--sora-border)] text-[var(--sora-text-muted)] hover:bg-white/5"
                }`}
              >
                {emoji} {uids.length > 0 ? uids.length : ""}
              </button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}
