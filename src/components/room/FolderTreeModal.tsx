"use client";

import React, { useState } from "react";
import { Download, Eye, FileText, FolderOpen } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatBytes } from "@/lib/utils/format";
import type { SoraFile } from "@/lib/types/sora";

interface FolderTreeModalProps {
  open: boolean;
  onClose: () => void;
  folderName: string;
  files: SoraFile[];
  onPreview: (file: SoraFile) => void;
  onDownload: (file: SoraFile) => void;
  onDownloadZip: (files: SoraFile[], folderName: string) => Promise<void>;
}

export function FolderTreeModal({
  open,
  onClose,
  folderName,
  files,
  onPreview,
  onDownload,
  onDownloadZip,
}: FolderTreeModalProps) {
  const [zipping, setZipping] = useState(false);

  const totalSize = files.reduce((acc, f) => acc + f.size, 0);

  const handleZip = async () => {
    setZipping(true);
    try {
      await onDownloadZip(files, folderName);
    } finally {
      setZipping(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={folderName}
      subtitle={`${files.length} files · ${formatBytes(totalSize)}`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-[var(--sora-border)] bg-black/20 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <FolderOpen className="h-4 w-4 text-amber-400" />
            <span>Directory Contents</span>
          </div>
          <button
            type="button"
            disabled={zipping}
            onClick={handleZip}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-60 transition"
          >
            <Download className="h-3.5 w-3.5" />
            {zipping ? "Zipping..." : "Download Folder (.zip)"}
          </button>
        </div>

        <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
          {files.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--sora-border)] bg-black/15 px-3 py-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                <span className="truncate font-mono-sora text-xs">
                  {f.relativePath || f.name}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-sora text-[11px] text-[var(--sora-text-muted)]">
                  {formatBytes(f.size)}
                </span>
                <button
                  type="button"
                  onClick={() => onPreview(f)}
                  aria-label="Preview"
                  className="rounded-lg p-1 hover:bg-white/10"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(f)}
                  aria-label="Download"
                  className="rounded-lg p-1 text-sky-400 hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
