"use client";

import React, { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Download, ShieldAlert } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useNotifications } from "@/components/providers/NotificationProvider";
import { getClientEnv } from "@/lib/env";

interface InviteQRModalProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  roomName: string;
  isPasswordProtected: boolean;
}

export function InviteQRModal({
  open,
  onClose,
  roomCode,
  roomName,
  isPasswordProtected,
}: InviteQRModalProps) {
  const { notify } = useNotifications();
  const qrWrapRef = useRef<HTMLDivElement>(null);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : getClientEnv().NEXT_PUBLIC_APP_URL;
  const inviteUrl = `${origin}/r/${roomCode}`;

  const copyLink = () => {
    navigator.clipboard.writeText(inviteUrl);
    notify({ title: "Invite link copied", variant: "success" });
  };

  const downloadQrPng = () => {
    const svg = qrWrapRef.current?.querySelector("svg");
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, 512, 512);
        ctx.drawImage(img, 32, 32, 448, 448);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `sora-${roomCode}-qr.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Invite to ${roomName}`}
      subtitle={`Sky Code: ${roomCode}`}
      maxWidth="max-w-sm"
    >
      <div className="flex flex-col items-center space-y-4">
        <div
          ref={qrWrapRef}
          className="rounded-2xl bg-white p-4 shadow-inner"
        >
          <QRCodeSVG value={inviteUrl} size={200} level="M" />
        </div>

        <div className="w-full rounded-xl border border-[var(--sora-border)] bg-black/25 px-3 py-2 text-center">
          <p className="font-mono-sora truncate text-xs text-sky-400">
            {inviteUrl}
          </p>
        </div>

        {isPasswordProtected && (
          <p className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 p-2.5 text-[11px] text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            This Sky is password-sealed. Share the password separately so
            invitees can unlock it.
          </p>
        )}

        <div className="flex w-full gap-2">
          <button
            type="button"
            onClick={copyLink}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-300 transition"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Link
          </button>
          <button
            type="button"
            onClick={downloadQrPng}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--sora-border)] px-3.5 py-2.5 text-xs font-semibold hover:bg-white/5 transition"
          >
            <Download className="h-3.5 w-3.5" />
            QR PNG
          </button>
        </div>
      </div>
    </Modal>
  );
}
