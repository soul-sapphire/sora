"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Search, X } from "lucide-react";
import { AvatarBadge } from "@/components/ui/AvatarBadge";
import {
  exportHistoryToCsv,
  exportHistoryToJson,
} from "@/lib/utils/csv-export";
import {
  formatBytes,
  formatExactTimestamp,
  formatRelativeTime,
} from "@/lib/utils/format";
import {
  HISTORY_EVENT_TYPES,
  type HistoryEventType,
  type SoraHistoryEvent,
} from "@/lib/types/sora";

interface ActivityDrawerProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  events: SoraHistoryEvent[];
}

export function ActivityDrawer({
  open,
  onClose,
  roomCode,
  events,
}: ActivityDrawerProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | HistoryEventType>("all");
  const [laneFilter, setLaneFilter] = useState<"all" | "cloud" | "p2p">("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (typeFilter !== "all" && ev.type !== typeFilter) return false;
      if (laneFilter !== "all" && ev.transferMode !== laneFilter) return false;
      if (
        q &&
        !ev.summary.toLowerCase().includes(q) &&
        !ev.actorName.toLowerCase().includes(q) &&
        !(ev.targetName ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [events, search, typeFilter, laneFilter]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 300 }}
            className="sora-glass relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--sora-border)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--sora-border)] pb-3.5">
              <div>
                <h2 className="text-base font-extrabold">Activity Timeline</h2>
                <p className="text-[11px] text-[var(--sora-text-muted)]">
                  {filtered.length} events recorded
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => exportHistoryToCsv(filtered, roomCode)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--sora-border)] px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white/5"
                >
                  <Download className="h-3 w-3" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => exportHistoryToJson(filtered, roomCode)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--sora-border)] px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white/5"
                >
                  JSON
                </button>
                <button
                  type="button"
                  aria-label="Close timeline"
                  onClick={onClose}
                  className="rounded-lg p-1.5 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="mt-3 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sora-text-muted)]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search actor, file, or action..."
                  className="w-full rounded-xl border border-[var(--sora-border)] bg-black/20 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-sky-400"
                />
              </div>
              <div className="flex gap-2">
                <select
                  aria-label="Filter by event type"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as "all" | HistoryEventType)
                  }
                  className="flex-1 rounded-xl border border-[var(--sora-border)] bg-slate-900/80 px-2.5 py-1.5 text-[11px] outline-none"
                >
                  <option value="all">All Event Types</option>
                  {HISTORY_EVENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by transfer lane"
                  value={laneFilter}
                  onChange={(e) =>
                    setLaneFilter(e.target.value as "all" | "cloud" | "p2p")
                  }
                  className="rounded-xl border border-[var(--sora-border)] bg-slate-900/80 px-2.5 py-1.5 text-[11px] outline-none"
                >
                  <option value="all">All Lanes</option>
                  <option value="cloud">Cloud Vault</option>
                  <option value="p2p">Direct P2P</option>
                </select>
              </div>
            </div>

            {/* Feed */}
            <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {filtered.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-[var(--sora-border)] bg-black/20 p-3 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AvatarBadge
                        avatarType="crest"
                        avatarValue={ev.actorAvatar}
                        accentColor={ev.actorAccent}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">
                          {ev.summary}
                        </p>
                        <p className="text-[10px] text-[var(--sora-text-muted)]">
                          {ev.actorDevice} · {formatRelativeTime(ev.createdAt)}
                        </p>
                      </div>
                    </div>
                    {ev.transferMode && (
                      <span className="rounded bg-sky-400/15 px-1.5 py-0.5 font-mono-sora text-[9px] font-bold uppercase text-sky-300 shrink-0">
                        {ev.transferMode}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono-sora text-[var(--sora-text-muted)]">
                    <span>{formatExactTimestamp(ev.createdAt)}</span>
                    {ev.sizeBytes !== null && (
                      <span>{formatBytes(ev.sizeBytes)}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
