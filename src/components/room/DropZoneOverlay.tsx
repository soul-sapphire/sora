"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { UploadCloud } from "lucide-react";

interface DropZoneOverlayProps {
  visible: boolean;
  roomName: string;
}

export function DropZoneOverlay({ visible, roomName }: DropZoneOverlayProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-6"
        >
          <motion.div
            initial={{ scale: 0.94 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0.94 }}
            className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-sky-400 bg-sky-400/10 px-10 py-14 text-center shadow-2xl"
          >
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-400/20 text-sky-400">
              <UploadCloud className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">
              Release to drop into this Sky
            </h2>
            <p className="mt-1 text-xs text-[var(--sora-text-muted)]">
              Files &amp; folders will beam directly into {roomName}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
