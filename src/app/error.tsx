"use client";

import React from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="sora-glass max-w-md rounded-3xl p-8 text-center space-y-4">
        <h1 className="text-xl font-extrabold">Something went wrong</h1>
        <p className="font-mono-sora text-xs text-rose-300 break-words">
          {error.message || "Unexpected client error"}
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl bg-sky-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="rounded-xl border border-[var(--sora-border)] px-4 py-2 text-xs font-semibold hover:bg-white/5"
          >
            Back to Hub
          </Link>
        </div>
      </div>
    </div>
  );
}
