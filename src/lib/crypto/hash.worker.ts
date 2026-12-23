/// <reference lib="webworker" />

const FULL_HASH_LIMIT = 32 * 1024 * 1024; // 32 MB
const SAMPLE_SIZE = 2 * 1024 * 1024; // 2 MB

function bufferToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, "0");
  }
  return hex;
}

self.onmessage = async (event: MessageEvent<{ id: string; file: File }>) => {
  const { id, file } = event.data;
  try {
    if (file.size <= FULL_HASH_LIMIT) {
      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", buf);
      self.postMessage({ id, hash: `sha256:${bufferToHex(digest)}` });
      return;
    }

    // Fast deterministic fingerprint for > 32 MB files:
    // SHA-256 of (8-byte size + first 2 MB + middle 2 MB + last 2 MB)
    const midStart = Math.max(0, Math.floor(file.size / 2) - SAMPLE_SIZE / 2);
    const tailStart = Math.max(0, file.size - SAMPLE_SIZE);

    const [headBuf, midBuf, tailBuf] = await Promise.all([
      file.slice(0, SAMPLE_SIZE).arrayBuffer(),
      file.slice(midStart, midStart + SAMPLE_SIZE).arrayBuffer(),
      file.slice(tailStart, file.size).arrayBuffer(),
    ]);

    const sizeBuf = new ArrayBuffer(8);
    new DataView(sizeBuf).setBigUint64(0, BigInt(file.size), false);

    const combined = new Uint8Array(
      sizeBuf.byteLength +
        headBuf.byteLength +
        midBuf.byteLength +
        tailBuf.byteLength
    );
    let offset = 0;
    combined.set(new Uint8Array(sizeBuf), offset);
    offset += sizeBuf.byteLength;
    combined.set(new Uint8Array(headBuf), offset);
    offset += headBuf.byteLength;
    combined.set(new Uint8Array(midBuf), offset);
    offset += midBuf.byteLength;
    combined.set(new Uint8Array(tailBuf), offset);

    const digest = await crypto.subtle.digest("SHA-256", combined.buffer);
    self.postMessage({ id, hash: `fp256:${bufferToHex(digest)}` });
  } catch (err) {
    self.postMessage({
      id,
      error: err instanceof Error ? err.message : "Hash worker failed",
    });
  }
};
