"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";

interface CreateBountyModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (title: string, notes: string) => Promise<void>;
}

export function CreateBountyModal({
  open,
  onClose,
  onCreate,
}: CreateBountyModalProps) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onCreate(title.trim(), notes.trim());
      setTitle("");
      setNotes("");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request a File (Bounty Card)"
      subtitle="Pin a placeholder so friends can click or drag a file right onto it"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--sora-text-muted)]">
            What do you need?
          </label>
          <input
            type="text"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Friday's raw raid footage"
            className="w-full rounded-xl border border-[var(--sora-border)] bg-black/25 px-3.5 py-2 text-sm outline-none focus:border-sky-400"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--sora-text-muted)]">
            Notes (optional)
          </label>
          <input
            type="text"
            maxLength={160}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="1080p MP4 or original folder..."
            className="w-full rounded-xl border border-[var(--sora-border)] bg-black/25 px-3.5 py-2 text-xs outline-none focus:border-sky-400"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--sora-border)] px-4 py-2 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-violet-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-violet-300 disabled:opacity-60"
          >
            {submitting ? "Posting..." : "Pin Request"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
