"use client";

let originalHref: string | null = null;

export function updateFaviconBadge(unreadCount: number): void {
  if (typeof document === "undefined") return;
  let link = document.querySelector<HTMLLinkElement>('link[rel*="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  if (!originalHref) {
    originalHref = link.href || "/icons/icon.svg";
  }

  if (unreadCount <= 0) {
    link.href = originalHref;
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Base Sora circle
  ctx.fillStyle = "#070B14";
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#38BDF8";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "bold 28px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("空", 32, 34);

  // Unread badge dot
  ctx.fillStyle = "#F43F5E";
  ctx.beginPath();
  ctx.arc(50, 14, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText(unreadCount > 9 ? "9+" : String(unreadCount), 50, 15);

  link.href = canvas.toDataURL("image/png");
}
