"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { Lock, ShieldCheck, Files, Users, Search, Globe } from "lucide-react";
import { getFirestoreDb } from "@/lib/firebase/client";
import { useIdentity } from "@/components/providers/IdentityProvider";
import { formatBytes, formatRelativeTime } from "@/lib/utils/format";
import { ROOM_TAGS, type SoraRoom } from "@/lib/types/sora";

export function PublicSkyDirectory() {
  const { firebaseConfigured } = useIdentity();
  const [rooms, setRooms] = useState<SoraRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTag, setActiveTag] = useState<string>("All");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!firebaseConfigured) {
      setLoading(false);
      return;
    }

    const db = getFirestoreDb();
    const q = query(
      collection(db, "rooms"),
      where("visibility", "==", "public"),
      orderBy("createdAt", "desc"),
      limit(30)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const items: SoraRoom[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as SoraRoom;
          if (!data.expiresAt || data.expiresAt > now) {
            items.push(data);
          }
        });
        setRooms(items);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, [firebaseConfigured]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      const tagOk = activeTag === "All" || r.tags.includes(activeTag);
      const searchOk =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q);
      return tagOk && searchOk;
    });
  }, [rooms, activeTag, search]);

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Globe className="h-4 w-4 text-sky-400" />
            Public Skies Directory
          </h2>
          <p className="text-xs text-[var(--sora-text-muted)]">
            Jump into open lobbies to share clips, study packs, or assets
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sora-text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter Skies by name or code..."
            className="w-full rounded-xl border border-[var(--sora-border)] bg-black/20 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-sky-400 transition"
          />
        </div>
      </div>

      {/* Tag Chips */}
      <div className="flex flex-wrap gap-1.5">
        {["All", ...ROOM_TAGS].map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setActiveTag(tag)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              activeTag === tag
                ? "bg-sky-400 text-slate-950 font-semibold"
                : "sora-card text-[var(--sora-text-muted)] hover:text-[var(--sora-text)]"
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="sora-card h-36 animate-pulse rounded-2xl p-4"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="sora-card rounded-2xl p-8 text-center">
          <p className="text-sm font-medium">
            {firebaseConfigured
              ? "No public Skies match that filter right now."
              : "Connect Firebase in .env.local to browse live Public Skies."}
          </p>
          <p className="mt-1 text-xs text-[var(--sora-text-muted)]">
            Open a new Public Sky above to start sharing with everyone.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((room) => (
            <Link
              key={room.code}
              href={`/r/${room.code}`}
              className="sora-card group flex flex-col justify-between rounded-2xl p-4 transition hover:-translate-y-0.5 hover:border-sky-400/50"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono-sora rounded-lg bg-sky-400/15 px-2 py-0.5 text-[11px] font-semibold text-sky-400">
                    {room.code}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {room.isE2EE && (
                      <span
                        title="Zero-Knowledge E2EE"
                        className="rounded-full bg-violet-500/20 p-1 text-violet-300"
                      >
                        <ShieldCheck className="h-3 w-3" />
                      </span>
                    )}
                    {room.isPasswordProtected && (
                      <span
                        title="Password Sealed"
                        className="rounded-full bg-amber-500/20 p-1 text-amber-300"
                      >
                        <Lock className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                </div>
                <h3 className="mt-2.5 text-sm font-bold group-hover:text-sky-400 transition line-clamp-1">
                  {room.name}
                </h3>
                {room.description && (
                  <p className="mt-1 text-xs text-[var(--sora-text-muted)] line-clamp-2">
                    {room.description}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--sora-border)] pt-2.5 text-[11px] text-[var(--sora-text-muted)]">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Files className="h-3 w-3" />
                    {room.stats.fileCount} ({formatBytes(room.stats.totalBytes)})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    {room.stats.activeMemberCount}
                  </span>
                </div>
                <span>{formatRelativeTime(room.createdAt)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
