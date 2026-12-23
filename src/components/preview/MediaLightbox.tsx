"use client";

import React, { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import { Highlight, themes } from "prism-react-renderer";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { WatchPartyPlayer } from "@/components/preview/WatchPartyPlayer";
import { decryptResponseToBlob } from "@/lib/crypto/e2ee";
import { getCodeLanguage } from "@/lib/utils/file-category";
import { formatBytes } from "@/lib/utils/format";
import type { SoraFile, WatchPartyState } from "@/lib/types/sora";

interface MediaLightboxProps {
  file: SoraFile | null;
  files: SoraFile[];
  roomCode: string;
  myUid: string;
  getIdToken: () => Promise<string>;
  e2eeKey: CryptoKey | null;
  watchParty: WatchPartyState;
  onSyncWatchParty: (patch: Partial<WatchPartyState>) => void;
  onSendWatchReaction: (emoji: string) => void;
  incomingReactions: { id: string; emoji: string }[];
  onClose: () => void;
  onSelectFile: (file: SoraFile) => void;
  onDownload: (file: SoraFile) => void;
}

export function MediaLightbox({
  file,
  files,
  roomCode,
  myUid,
  getIdToken,
  e2eeKey,
  watchParty,
  onSyncWatchParty,
  onSendWatchReaction,
  incomingReactions,
  onClose,
  onSelectFile,
  onDownload,
}: MediaLightboxProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [file, onClose]);

  useEffect(() => {
    if (!file) return;
    let revokedUrl: string | null = null;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      setPreviewUrl(null);
      setTextContent(null);
      setZoom(1);

      try {
        if (file.isEncrypted && !e2eeKey) {
          throw new Error("Unlock this Sealed Sky to preview E2EE files.");
        }
        if (file.isEncrypted && file.size > 250 * 1024 * 1024) {
          throw new Error(
            "Encrypted files over 250 MB should be streamed directly to disk via Download."
          );
        }

        const token = await getIdToken();
        const res = await fetch("/api/r2/presign-get", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            roomCode,
            fileId: file.id,
            preview: true,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load preview");

        let resolvedUrl = data.url as string;

        if (file.isEncrypted && e2eeKey) {
          const encRes = await fetch(resolvedUrl);
          if (!encRes.ok) throw new Error("Failed to fetch encrypted object");
          const blob = await decryptResponseToBlob(
            encRes,
            e2eeKey,
            file.originalMimeType
          );
          resolvedUrl = URL.createObjectURL(blob);
          revokedUrl = resolvedUrl;
        }

        if (cancelled) return;

        if (file.category === "code") {
          const txtRes = await fetch(resolvedUrl);
          const txt = await txtRes.text();
          if (!cancelled) setTextContent(txt.slice(0, 200_000));
        } else {
          setPreviewUrl(resolvedUrl);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Preview unavailable");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [file, roomCode, getIdToken, e2eeKey]);

  if (!file) return null;

  const previewableList = files.filter((f) => f.uploadStatus === "ready");
  const idx = previewableList.findIndex((f) => f.id === file.id);
  const prevFile = idx > 0 ? previewableList[idx - 1] : null;
  const nextFile =
    idx >= 0 && idx < previewableList.length - 1
      ? previewableList[idx + 1]
      : null;

  const isMarkdown = /\.(md|mdx)$/i.test(file.name);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold">{file.name}</h2>
          <p className="font-mono-sora text-[11px] text-slate-400">
            {formatBytes(file.size)} · {file.senderName}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {file.category === "image" && (
            <>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                className="rounded-lg border border-white/15 p-1.5 hover:bg-white/10"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                className="rounded-lg border border-white/15 p-1.5 hover:bg-white/10"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onDownload(file)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-300"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
          <button
            type="button"
            aria-label="Close preview"
            onClick={onClose}
            className="rounded-xl border border-white/15 p-1.5 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-4 sm:p-8">
        {prevFile && (
          <button
            type="button"
            aria-label="Previous file"
            onClick={() => onSelectFile(prevFile)}
            className="absolute left-3 z-10 rounded-full bg-black/50 p-2.5 text-white hover:bg-black/80"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {nextFile && (
          <button
            type="button"
            aria-label="Next file"
            onClick={() => onSelectFile(nextFile)}
            className="absolute right-3 z-10 rounded-full bg-black/50 p-2.5 text-white hover:bg-black/80"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        {loading && (
          <div className="flex flex-col items-center gap-2 text-xs text-slate-300">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
            Loading preview...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6 text-center text-xs text-rose-200">
            {error}
          </div>
        )}

        {!loading && !error && file.category === "image" && previewUrl && (
          <img
            src={previewUrl}
            alt={file.name}
            style={{ transform: `scale(${zoom})` }}
            className="max-h-[78vh] max-w-full rounded-xl object-contain transition-transform"
          />
        )}

        {!loading && !error && file.category === "video" && previewUrl && (
          <div className="w-full max-w-4xl">
            <WatchPartyPlayer
              src={previewUrl}
              fileId={file.id}
              fileName={file.name}
              mediaType="video"
              myUid={myUid}
              watchParty={watchParty}
              onSyncState={onSyncWatchParty}
              onSendReaction={onSendWatchReaction}
              incomingReactions={incomingReactions}
            />
          </div>
        )}

        {!loading && !error && file.category === "audio" && previewUrl && (
          <div className="w-full max-w-2xl">
            <WatchPartyPlayer
              src={previewUrl}
              fileId={file.id}
              fileName={file.name}
              mediaType="audio"
              myUid={myUid}
              watchParty={watchParty}
              onSyncState={onSyncWatchParty}
              onSendReaction={onSendWatchReaction}
              incomingReactions={incomingReactions}
            />
          </div>
        )}

        {!loading && !error && file.category === "pdf" && previewUrl && (
          <iframe
            src={previewUrl}
            title={file.name}
            className="h-[78vh] w-full max-w-5xl rounded-2xl border border-white/10 bg-white"
          />
        )}

        {!loading && !error && file.category === "code" && textContent !== null && (
          <div className="sora-glass relative max-h-[78vh] w-full max-w-4xl overflow-auto rounded-2xl p-5">
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(textContent)}
              className="sticky top-0 float-right inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20"
            >
              <Copy className="h-3 w-3" />
              Copy
            </button>

            {isMarkdown ? (
              <div className="prose prose-invert prose-sm max-w-none">
                <ReactMarkdown rehypePlugins={[rehypeSanitize]}>
                  {textContent}
                </ReactMarkdown>
              </div>
            ) : (
              <Highlight
                theme={themes.nightOwl}
                code={textContent}
                language={getCodeLanguage(file.name)}
              >
                {({ style, tokens, getLineProps, getTokenProps }) => (
                  <pre
                    style={{ ...style, background: "transparent" }}
                    className="font-mono-sora text-xs leading-relaxed"
                  >
                    {tokens.map((line, i) => (
                      <div key={i} {...getLineProps({ line })}>
                        <span className="mr-4 inline-block w-7 select-none text-right text-slate-500">
                          {i + 1}
                        </span>
                        {line.map((token, key) => (
                          <span key={key} {...getTokenProps({ token })} />
                        ))}
                      </div>
                    ))}
                  </pre>
                )}
              </Highlight>
            )}
          </div>
        )}

        {!loading &&
          !error &&
          !["image", "video", "audio", "pdf", "code"].includes(file.category) && (
            <div className="sora-glass rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm font-bold">
                Inline preview is not available for this file type.
              </p>
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-5 py-2.5 text-xs font-bold text-slate-950"
              >
                <Download className="h-4 w-4" />
                Download {file.name}
              </button>
            </div>
          )}
      </div>
    </div>
  );
}
