"use client";

export const DEFAULT_E2EE_CHUNK_SIZE = 1024 * 1024; // 1 MB plaintext per frame
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

/**
 * Framing format per chunk:
 * [4-byte uint32 big-endian plaintext/ciphertext payload length][12-byte IV][ciphertext + 16-byte GCM tag]
 * Here uint32 stores (ciphertextWithTag.byteLength) so the decoder knows the exact frame size.
 */
export async function encryptChunk(
  key: CryptoKey,
  plaintext: ArrayBuffer
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = new Uint8Array(new ArrayBuffer(IV_LENGTH));
  crypto.getRandomValues(iv);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );
  const cipherBytes = new Uint8Array(cipherBuf);
  const frame = new Uint8Array(
    new ArrayBuffer(4 + IV_LENGTH + cipherBytes.byteLength)
  );
  const view = new DataView(frame.buffer);
  view.setUint32(0, cipherBytes.byteLength, false);
  frame.set(iv, 4);
  frame.set(cipherBytes, 4 + IV_LENGTH);
  return frame;
}

export async function decryptChunk(
  key: CryptoKey,
  iv: Uint8Array<ArrayBuffer>,
  ciphertextWithTag: Uint8Array<ArrayBuffer>
): Promise<Uint8Array<ArrayBuffer>> {
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertextWithTag
  );
  return new Uint8Array(plainBuf);
}

/**
 * Computes the exact encrypted byte size for a given plaintext file size
 * so we can report accurate sizes or decide single-PUT vs multipart.
 */
export function computeEncryptedSize(
  plaintextSize: number,
  chunkSize = DEFAULT_E2EE_CHUNK_SIZE
): number {
  if (plaintextSize === 0) {
    return 4 + IV_LENGTH + TAG_LENGTH;
  }
  const fullChunks = Math.floor(plaintextSize / chunkSize);
  const remainder = plaintextSize % chunkSize;
  const overheadPerChunk = 4 + IV_LENGTH + TAG_LENGTH;
  return (
    plaintextSize +
    fullChunks * overheadPerChunk +
    (remainder > 0 ? overheadPerChunk : 0)
  );
}

/**
 * Encrypts a File/Blob into an encrypted Blob in chunks (keeping peak memory low).
 * For very large files (> 1 GB), we slice and encrypt chunk-by-chunk into Blob parts.
 */
export async function encryptFileToBlob(
  file: Blob,
  key: CryptoKey,
  chunkSize = DEFAULT_E2EE_CHUNK_SIZE,
  onProgress?: (fraction: number) => void
): Promise<Blob> {
  const parts: BlobPart[] = [];
  if (file.size === 0) {
    const emptyFrame = await encryptChunk(key, new ArrayBuffer(0));
    parts.push(emptyFrame);
    onProgress?.(1);
    return new Blob(parts, { type: "application/octet-stream" });
  }

  let offset = 0;
  while (offset < file.size) {
    const end = Math.min(offset + chunkSize, file.size);
    const sliceBuf = await file.slice(offset, end).arrayBuffer();
    const frame = await encryptChunk(key, sliceBuf);
    parts.push(frame);
    offset = end;
    onProgress?.(offset / file.size);
  }
  return new Blob(parts, { type: "application/octet-stream" });
}

/**
 * Creates a TransformStream that decrypts framed AES-GCM chunks on the fly
 * without holding the entire file in memory. Ideal for File System Access API streaming.
 */
export function createE2EEDecryptTransformStream(
  key: CryptoKey
): TransformStream<Uint8Array, Uint8Array> {
  let buffer = new Uint8Array(new ArrayBuffer(0));

  const appendBuffer = (chunk: Uint8Array) => {
    const next = new Uint8Array(new ArrayBuffer(buffer.length + chunk.length));
    next.set(buffer, 0);
    next.set(chunk, buffer.length);
    buffer = next;
  };

  return new TransformStream<Uint8Array, Uint8Array>({
    async transform(chunk, controller) {
      appendBuffer(chunk);

      while (buffer.length >= 4) {
        const view = new DataView(
          buffer.buffer,
          buffer.byteOffset,
          buffer.byteLength
        );
        const cipherLen = view.getUint32(0, false);
        const totalFrameLen = 4 + IV_LENGTH + cipherLen;
        if (buffer.length < totalFrameLen) {
          break;
        }

        const iv = new Uint8Array(new ArrayBuffer(IV_LENGTH));
        iv.set(buffer.subarray(4, 4 + IV_LENGTH));

        const cipher = new Uint8Array(new ArrayBuffer(cipherLen));
        cipher.set(buffer.subarray(4 + IV_LENGTH, totalFrameLen));

        const remaining = new Uint8Array(
          new ArrayBuffer(buffer.length - totalFrameLen)
        );
        remaining.set(buffer.subarray(totalFrameLen));
        buffer = remaining;

        const plain = await decryptChunk(key, iv, cipher);
        controller.enqueue(plain);
      }
    },
    flush(controller) {
      if (buffer.length > 0) {
        controller.error(
          new Error("Truncated encrypted stream: incomplete final frame")
        );
      }
    },
  });
}

/**
 * Decrypts a response stream into a Blob (for files <= 250 MB used in inline previews).
 */
export async function decryptResponseToBlob(
  response: Response,
  key: CryptoKey,
  mimeType: string
): Promise<Blob> {
  if (!response.body) {
    throw new Error("Response has no body stream");
  }
  const decryptedStream = response.body.pipeThrough(
    createE2EEDecryptTransformStream(key)
  );
  const reader = decryptedStream.getReader();
  const chunks: BlobPart[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      const copy = new Uint8Array(new ArrayBuffer(value.byteLength));
      copy.set(value);
      chunks.push(copy);
    }
  }
  return new Blob(chunks, { type: mimeType || "application/octet-stream" });
}
