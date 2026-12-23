"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  Cloud,
  Flame,
  FolderOpen,
  FolderUp,
  LayoutGrid,
  List,
  Plus,
  Search,
  UploadCloud,
  Zap,
} from "lucide-react";
import { FileCard } from "@/components/room/FileCard";
import { FolderTreeModal } from "@/components/room/FolderTreeModal";
import { formatBytes } from "@/lib/utils/format";
import type {
  FileCategory,
  SoraFile,
  TransferMode,
} from "@/lib/types/sora";

interface FileVaultGridProps {
  files: SoraFile[];
  myUid: string;
  isHost: boolean;
  canUpload: boolean;
  transferMode: TransferMode;
  onTransferModeChange: (mode: TransferMode) => void;
  hasP2PTarget: boolean;
  driftExpiryMinutes: number | null;
  onDriftExpiryChange: (mins: number | null) => void;
  burnAfterDownloads: number | null;
  onBurnAfterChange: (count: number | null) => void;
  onPickFiles: (files: FileList) => void;
  onPickFolder: (files: FileList) => void;
  onRequestBounty: () => void;
  onPreview: (file: SoraFile) => void;
  onDownload: (file: SoraFile) => void;
  onDownloadAllZip: () => Promise<void>;
  onDownloadFolderZip: (files: SoraFile[], folderName: string) => Promise<void>;
  onTogglePin: (file: SoraFile) => void;
  onDelete: (file: SoraFile) => void;
  onToggleReaction: (file: SoraFile, emoji: string) => void;
  highlightedFileId: string | null;
}

const CATEGORIES: { id: "all" | FileCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "image", label: "Images" },
  { id: "video", label: "Video" },
  { id: "audio", label: "Audio" },
  { id: "pdf", label: "PDF" },
  { id: "code", label: "Code" },
  { id: "archive", label: "Archives" },
];

export function FileVaultGrid({
  files,
  myUid,
  isHost,
  canUpload,
  transferMode,
  onTransferModeChange,
  hasP2PTarget,
  driftExpiryMinutes,
  onDriftExpiryChange,
  burnAfterDownloads,
  onBurnAfterChange,
  onPickFiles,
  onPickFolder,
  onRequestBounty,
  onPreview,
  onDownload,
  onDownloadAllZip,
  onDownloadFolderZip,
  onTogglePin,
  onDelete,
  onToggleReaction,
  highlightedFileId,
}: FileVaultGridProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"all" | FileCategory>("all");
  const [sortBy, setSortBy] = useState<"newest" | "largest" | "name">("newest");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [zippingAll, setZippingAll] = useState(false);
  const [activeFolder, setActiveFolder] = useState<{
    name: string;
    files: SoraFile[];
  } | null>(null);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = files.filter((f) => {
      if (f.uploadStatus === "failed") return false;
      const catOk = category === "all" || f.category === category;
      const qOk = !q || f.name.toLowerCase().includes(q);
      return catOk && qOk;
    });

    list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === "largest") return b.size - a.size;
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return b.createdAt - a.createdAt;
    });
    return list;
  }, [files, search, category, sortBy]);

  // Group folder batches into collapsible folder cards
  const { folderGroups, standaloneFiles } = useMemo(() => {
    const groups = new Map<string, { name: string; files: SoraFile[] }>();
    const standalone: SoraFile[] = [];

    for (const f of filteredFiles) {
      if (f.folderBatchId && f.folderRootName) {
        const existing = groups.get(f.folderBatchId);
        if (existing) {
          existing.files.push(f);
        } else {
          groups.set(f.folderBatchId, { name: f.folderRootName, files: [f] });
        }
      } else {
        standalone.push(f);
      }
    }

    return {
      folderGroups: Array.from(groups.entries()),
      standaloneFiles: standalone,
    };
  }, [filteredFiles]);

  const handleDownloadAll = async () => {
    setZippingAll(true);
    try {
      await onDownloadAllZip();
    } finally {
      setZippingAll(false);
    }
  };

  return (
    <section className="space-y-4">
      {/* Upload & Lane Controls */}
      {canUpload && (
        <div className="sora-card rounded-2xl p-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {/* Lane Toggle */}
            <div className="inline-flex rounded-xl border border-[var(--sora-border)] bg-black/25 p-1">
              <button
                type="button"
                onClick={() => onTransferModeChange("cloud")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  transferMode === "cloud"
                    ? "bg-sky-400 text-slate-950"
                    : "text-[var(--sora-text-muted)] hover:text-[var(--sora-text)]"
                }`}
              >
                <Cloud className="h-3.5 w-3.5" />
                Cloud Vault
              </button>
              <button
                type="button"
                onClick={() => onTransferModeChange("p2p")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  transferMode === "p2p"
                    ? "bg-amber-400 text-slate-950"
                    : "text-[var(--sora-text-muted)] hover:text-[var(--sora-text)]"
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                Direct P2P
              </button>
            </div>

            {transferMode === "p2p" && !hasP2PTarget && (
              <span className="text-[11px] text-amber-300">
                Select a peer on Live Radar above to beam directly
              </span>
            )}

            {/* Drift / Fūin Controls (Cloud Vault) */}
            {transferMode === "cloud" && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-rose-300 font-medium pl-1">
                  <Flame className="h-3 w-3" />
                  Fūin:
                </span>
                <select
                  aria-label="Self-destruct timer"
                  value={driftExpiryMinutes ?? ""}
                  onChange={(e) =>
                    onDriftExpiryChange(
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  className="rounded-xl border border-[var(--sora-border)] bg-slate-900/80 px-2.5 py-1.5 text-[11px] outline-none"
                >
                  <option value="">Room Lifetime</option>
                  <option value="10">10 mins</option>
                  <option value="60">1 hour</option>
                  <option value="1440">24 hours</option>
                  <option value="10080">7 days</option>
                </select>

                <select
                  aria-label="Burn after downloads"
                  value={burnAfterDownloads ?? ""}
                  onChange={(e) =>
                    onBurnAfterChange(
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  className="rounded-xl border border-[var(--sora-border)] bg-slate-900/80 px-2.5 py-1.5 text-[11px] outline-none"
                >
                  <option value="">Unlimited DLs</option>
                  <option value="1">Burn after 1 DL</option>
                  <option value="3">Burn after 3 DLs</option>
                  <option value="5">Burn after 5 DLs</option>
                </select>
              </div>
            )}
          </div>

          {/* Drop Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 transition">
              <UploadCloud className="h-4 w-4" />
              Drop Files
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) onPickFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--sora-border)] px-3.5 py-2 text-xs font-semibold hover:bg-white/5 transition">
              <FolderUp className="h-3.5 w-3.5 text-amber-400" />
              Drop Folder
              <input
                type="file"
                multiple
                webkitdirectory=""
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) onPickFolder(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>

            <button
              type="button"
              onClick={onRequestBounty}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sora-border)] px-3.5 py-2 text-xs font-semibold hover:bg-white/5 transition"
            >
              <Plus className="h-3.5 w-3.5 text-violet-400" />
              Request File
            </button>
          </div>
        </div>
      )}

      {/* Search, Filters, Sort, Download All */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                category === c.id
                  ? "bg-sky-400 text-slate-950 font-semibold"
                  : "sora-card text-[var(--sora-text-muted)] hover:text-[var(--sora-text)]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-48">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sora-text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search vault..."
              className="w-full rounded-xl border border-[var(--sora-border)] bg-black/20 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-sky-400"
            />
          </div>

          <select
            aria-label="Sort files"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "newest" | "largest" | "name")
            }
            className="rounded-xl border border-[var(--sora-border)] bg-slate-900/80 px-2.5 py-1.5 text-xs outline-none"
          >
            <option value="newest">Newest</option>
            <option value="largest">Largest</option>
            <option value="name">Name</option>
          </select>

          <div className="inline-flex rounded-xl border border-[var(--sora-border)] p-0.5">
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setViewMode("grid")}
              className={`rounded-lg p-1.5 ${
                viewMode === "grid" ? "bg-white/10 text-sky-400" : ""
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="List view"
              onClick={() => setViewMode("list")}
              className={`rounded-lg p-1.5 ${
                viewMode === "list" ? "bg-white/10 text-sky-400" : ""
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>

          {files.some((f) => f.uploadStatus === "ready") && (
            <button
              type="button"
              disabled={zippingAll}
              onClick={handleDownloadAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sora-border)] px-3 py-1.5 text-xs font-semibold hover:bg-white/5 disabled:opacity-60 transition"
            >
              <Archive className="h-3.5 w-3.5 text-sky-400" />
              {zippingAll ? "Zipping..." : "Download All (.zip)"}
            </button>
          )}
        </div>
      </div>

      {/* Vault Grid / List */}
      {folderGroups.length === 0 && standaloneFiles.length === 0 ? (
        <div className="sora-card rounded-3xl p-12 text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-400/10 text-sky-400">
            <UploadCloud className="h-7 w-7" />
          </div>
          <h3 className="text-base font-bold">This Sky is clear</h3>
          <p className="mx-auto max-w-sm text-xs text-[var(--sora-text-muted)]">
            Drag and drop any file or folder anywhere on this window, or press{" "}
            <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono-sora">
              Ctrl+V
            </kbd>{" "}
            to teleport a screenshot or snippet.
          </p>
        </div>
      ) : (
        <div
          className={
            viewMode === "grid"
              ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              : "space-y-2"
          }
        >
          {/* Folder Cards */}
          {folderGroups.map(([batchId, group]) => {
            const totalSize = group.files.reduce((acc, f) => acc + f.size, 0);
            return (
              <button
                key={batchId}
                type="button"
                onClick={() => setActiveFolder(group)}
                className="sora-card flex flex-col justify-between rounded-2xl p-4 text-left hover:-translate-y-0.5 hover:border-amber-400/50 transition"
              >
                <div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-400">
                    <FolderOpen className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 truncate text-sm font-bold">
                    {group.name}
                  </h3>
                  <p className="mt-1 font-mono-sora text-[11px] text-[var(--sora-text-muted)]">
                    {group.files.length} files · {formatBytes(totalSize)}
                  </p>
                </div>
                <p className="mt-4 border-t border-[var(--sora-border)] pt-2.5 text-[11px] font-semibold text-amber-400">
                  Open Directory Tree →
                </p>
              </button>
            );
          })}

          {/* Standalone Files */}
          {standaloneFiles.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              myUid={myUid}
              canDelete={isHost || file.senderUid === myUid}
              viewMode={viewMode}
              highlighted={highlightedFileId === file.id}
              onPreview={onPreview}
              onDownload={onDownload}
              onTogglePin={onTogglePin}
              onDelete={onDelete}
              onToggleReaction={onToggleReaction}
            />
          ))}
        </div>
      )}

      {activeFolder && (
        <FolderTreeModal
          open={Boolean(activeFolder)}
          onClose={() => setActiveFolder(null)}
          folderName={activeFolder.name}
          files={activeFolder.files}
          onPreview={onPreview}
          onDownload={onDownload}
          onDownloadZip={onDownloadFolderZip}
        />
      )}
    </section>
  );
}
