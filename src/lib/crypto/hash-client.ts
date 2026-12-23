"use client";

let workerInstance: Worker | null = null;
const pending = new Map<
  string,
  { resolve: (hash: string) => void; reject: (err: Error) => void }
>();

function getWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return null;
  }
  if (!workerInstance) {
    workerInstance = new Worker(
      new URL("./hash.worker.ts", import.meta.url),
      { type: "module" }
    );
    workerInstance.onmessage = (
      ev: MessageEvent<{ id: string; hash?: string; error?: string }>
    ) => {
      const entry = pending.get(ev.data.id);
      if (!entry) return;
      pending.delete(ev.data.id);
      if (ev.data.error) entry.reject(new Error(ev.data.error));
      else entry.resolve(ev.data.hash ?? "");
    };
  }
  return workerInstance;
}

export async function computeFileFingerprint(file: File): Promise<string> {
  const worker = getWorker();
  if (worker) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return new Promise<string>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, file });
    });
  }

  // Fallback on main thread if Worker unsupported
  const buf = await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, "0");
  }
  return `fp256:${hex}`;
}
