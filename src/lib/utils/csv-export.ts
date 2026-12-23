import type { SoraHistoryEvent } from "@/lib/types/sora";
import { formatExactTimestamp } from "@/lib/utils/format";

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function sanitizeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '""';
  let str = String(raw);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function exportHistoryToCsv(
  events: SoraHistoryEvent[],
  roomCode: string
): void {
  const headers = [
    "Timestamp",
    "Type",
    "Actor",
    "Device",
    "Target",
    "Size (Bytes)",
    "Lane",
    "Summary",
  ];

  const rows = events.map((ev) => [
    sanitizeCsvCell(formatExactTimestamp(ev.createdAt)),
    sanitizeCsvCell(ev.type),
    sanitizeCsvCell(ev.actorName),
    sanitizeCsvCell(ev.actorDevice),
    sanitizeCsvCell(ev.targetName ?? ""),
    sanitizeCsvCell(ev.sizeBytes ?? ""),
    sanitizeCsvCell(ev.transferMode ?? ""),
    sanitizeCsvCell(ev.summary),
  ]);

  const csvContent = [
    headers.map((h) => sanitizeCsvCell(h)).join(","),
    ...rows.map((r) => r.join(",")),
  ].join("\r\n");

  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });
  triggerBlobDownload(blob, `sora-${roomCode}-history.csv`);
}

export function exportHistoryToJson(
  events: SoraHistoryEvent[],
  roomCode: string
): void {
  const blob = new Blob([JSON.stringify(events, null, 2)], {
    type: "application/json;charset=utf-8;",
  });
  triggerBlobDownload(blob, `sora-${roomCode}-history.json`);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
