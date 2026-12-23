"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  ExternalLink,
  Link as LinkIcon,
  MessageSquareText,
  Pin,
  Send,
  Trash2,
} from "lucide-react";
import { useNotifications } from "@/components/providers/NotificationProvider";
import { formatRelativeTime } from "@/lib/utils/format";
import type { SoraScratchpadNote } from "@/lib/types/sora";

interface ScratchpadBarProps {
  notes: SoraScratchpadNote[];
  myUid: string;
  isHost: boolean;
  canPost: boolean;
  onPostNote: (
    kind: "text" | "link" | "code",
    content: string,
    language: string | null
  ) => Promise<void>;
  onTogglePin: (note: SoraScratchpadNote) => void;
  onDeleteNote: (noteId: string) => void;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function ScratchpadBar({
  notes,
  myUid,
  isHost,
  canPost,
  onPostNote,
  onTogglePin,
  onDeleteNote,
}: ScratchpadBarProps) {
  const { notify } = useNotifications();
  const [collapsed, setCollapsed] = useState(false);
  const [content, setContent] = useState("");
  const [kind, setKind] = useState<"auto" | "text" | "link" | "code">("auto");
  const [language, setLanguage] = useState("typescript");
  const [posting, setPosting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;

    let resolvedKind: "text" | "link" | "code" =
      kind === "auto" ? "text" : kind;
    if (kind === "auto") {
      if (isSafeHttpUrl(trimmed) && !trimmed.includes("\n")) {
        resolvedKind = "link";
      } else if (
        trimmed.includes("\n") &&
        /[{};=<>()]/.test(trimmed)
      ) {
        resolvedKind = "code";
      }
    }

    setPosting(true);
    try {
      await onPostNote(
        resolvedKind,
        trimmed,
        resolvedKind === "code" ? language : null
      );
      setContent("");
    } finally {
      setPosting(false);
    }
  };

  const sortedNotes = [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt - a.createdAt;
  });

  return (
    <section className="sora-card rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--sora-text-muted)] hover:text-[var(--sora-text)] transition"
        >
          <MessageSquareText className="h-3.5 w-3.5 text-sky-400" />
          Sora Scratchpad ({notes.length})
          {collapsed ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="mt-3 space-y-3">
          {canPost && (
            <form onSubmit={handleSubmit} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Note type"
                  value={kind}
                  onChange={(e) =>
                    setKind(e.target.value as "auto" | "text" | "link" | "code")
                  }
                  className="rounded-xl border border-[var(--sora-border)] bg-slate-900/80 px-2.5 py-1.5 text-[11px] outline-none"
                >
                  <option value="auto">Auto-detect</option>
                  <option value="text">Note</option>
                  <option value="link">Link</option>
                  <option value="code">Code Snippet</option>
                </select>

                {kind === "code" && (
                  <select
                    aria-label="Code language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="rounded-xl border border-[var(--sora-border)] bg-slate-900/80 px-2.5 py-1.5 text-[11px] outline-none"
                  >
                    <option value="typescript">TypeScript</option>
                    <option value="javascript">JavaScript</option>
                    <option value="python">Python</option>
                    <option value="json">JSON</option>
                    <option value="bash">Shell</option>
                  </select>
                )}
              </div>

              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Teleport a URL, quick note, or code snippet..."
                  className="w-full resize-none rounded-xl border border-[var(--sora-border)] bg-black/25 px-3 py-2 text-xs outline-none focus:border-sky-400 transition"
                />
                <button
                  type="submit"
                  disabled={posting || !content.trim()}
                  aria-label="Post to Scratchpad"
                  className="shrink-0 rounded-xl bg-sky-400 px-3.5 text-slate-950 hover:bg-sky-300 disabled:opacity-50 transition flex items-center justify-center"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {sortedNotes.length > 0 && (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {sortedNotes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[var(--sora-border)] bg-black/20 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className="font-bold"
                        style={{ color: n.authorAccent }}
                      >
                        {n.authorName}
                      </span>
                      <span className="text-[var(--sora-text-muted)]">
                        {n.authorDevice} · {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(n.content);
                          notify({ title: "Copied to clipboard", variant: "info" });
                        }}
                        aria-label="Copy note"
                        className="rounded-lg p-1 text-[var(--sora-text-muted)] hover:bg-white/10"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePin(n)}
                        aria-label="Pin note"
                        className={`rounded-lg p-1 hover:bg-white/10 ${
                          n.pinned ? "text-amber-400" : "text-[var(--sora-text-muted)]"
                        }`}
                      >
                        <Pin className="h-3 w-3" />
                      </button>
                      {(isHost || n.authorUid === myUid) && (
                        <button
                          type="button"
                          onClick={() => onDeleteNote(n.id)}
                          aria-label="Delete note"
                          className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {n.kind === "link" && isSafeHttpUrl(n.content) ? (
                    <a
                      href={n.content}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:underline break-all"
                    >
                      <LinkIcon className="h-3 w-3 shrink-0" />
                      {n.content}
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : n.kind === "code" ? (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono-sora text-amber-300">
                        <Code2 className="h-3 w-3" />
                        {n.language || "code"}
                      </span>
                      <pre className="font-mono-sora overflow-x-auto rounded-lg bg-slate-950/80 p-2.5 text-[11px] text-slate-200">
                        {n.content}
                      </pre>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap text-xs leading-relaxed break-words">
                      {n.content}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
