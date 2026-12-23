"use client";

import { doc, setDoc, updateDoc, increment } from "firebase/firestore";
import { getFirestoreDb } from "@/lib/firebase/client";
import {
  DEFAULT_E2EE_CHUNK_SIZE,
  encryptFileToBlob,
} from "@/lib/crypto/e2ee";
import {
  deleteResumableUpload,
  getResumableUpload,
  makeResumeKey,
  saveResumableUpload,
} from "@/lib/transfer/resume-store";
import { detectFileCategory } from "@/lib/utils/file-category";
import type { SoraFile, SoraHistoryEvent } from "@/lib/types/sora";

const SINGLE_PUT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const MULTIPART_PART_SIZE = 10 * 1024 * 1024; // 10 MB
const MULTIPART_CONCURRENCY = 3;

export interface CloudUploadOptions {
  roomCode: string;
  fileId: string;
  file: File;
  relativePath: string | null;
  folderBatchId: string | null;
  folderRootName: string | null;
  contentHash: string;
  idToken: string;
  sender: {
    uid: string;
    name: string;
    avatar: string;
    accent: string;
    device: string;
  };
  e2eeKey: CryptoKey | null;
  keyVersion: number | null;
  expiresAt: number | null;
  maxDownloads: number | null;
  bountyId: string | null;
  signal: AbortSignal;
  onProgress: (loadedBytes: number, totalBytes: number, speedBps: number) => void;
}

async function apiPost<T>(
  path: string,
  idToken: string,
  body: unknown,
  signal?: AbortSignal
): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request to ${path} failed (${res.status})`);
  }
  return data as T;
}

function uploadBlobViaXhr(
  url: string,
  blob: Blob,
  contentType: string | null,
  signal: AbortSignal,
  onProgress: (loaded: number) => void
): Promise<{ etag: string; status: number }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    if (contentType) {
      xhr.setRequestHeader("Content-Type", contentType);
    }

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException("Upload aborted", "AbortError"));
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(ev.loaded);
      }
    };

    xhr.onload = () => {
      signal.removeEventListener("abort", onAbort);
      const rawEtag = xhr.getResponseHeader("ETag") || xhr.getResponseHeader("etag") || "";
      const cleanEtag = rawEtag.replace(/^"+|"+$/g, "");
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ etag: cleanEtag || `"part"`, status: xhr.status });
      } else {
        resolve({ etag: "", status: xhr.status });
      }
    };

    xhr.onerror = () => {
      signal.removeEventListener("abort", onAbort);
      reject(new Error("Network error while uploading to R2"));
    };

    xhr.send(blob);
  });
}

export async function runCloudUpload(opts: CloudUploadOptions): Promise<SoraFile> {
  const db = getFirestoreDb();
  const isEncrypted = Boolean(opts.e2eeKey);
  const originalMime = opts.file.type || "application/octet-stream";
  const category = detectFileCategory(opts.file.name, originalMime);

  let payloadBlob: Blob = opts.file;
  if (opts.e2eeKey) {
    payloadBlob = await encryptFileToBlob(
      opts.file,
      opts.e2eeKey,
      DEFAULT_E2EE_CHUNK_SIZE
    );
  }

  const totalBytes = payloadBlob.size;
  const now = Date.now();
  const fileDoc: SoraFile = {
    id: opts.fileId,
    name: opts.file.name,
    relativePath: opts.relativePath,
    folderBatchId: opts.folderBatchId,
    folderRootName: opts.folderRootName,
    size: opts.file.size,
    mimeType: originalMime,
    category,
    contentHash: opts.contentHash,
    transferMode: "cloud",
    storageKey: null,
    uploadStatus: "uploading",
    senderUid: opts.sender.uid,
    senderName: opts.sender.name,
    senderAvatar: opts.sender.avatar,
    senderAccent: opts.sender.accent,
    senderDevice: opts.sender.device,
    createdAt: now,
    isEncrypted,
    keyVersion: isEncrypted ? opts.keyVersion : null,
    chunkSize: isEncrypted ? DEFAULT_E2EE_CHUNK_SIZE : null,
    originalMimeType: originalMime,
    expiresAt: opts.expiresAt,
    maxDownloads: opts.maxDownloads,
    downloadCount: 0,
    burnRedacted: false,
    claimedByName: null,
    claimedAt: null,
    pinned: false,
    reactions: {},
    bountyId: opts.bountyId,
  };

  const fileRef = doc(db, "rooms", opts.roomCode, "files", opts.fileId);
  await setDoc(fileRef, fileDoc);

  const startTime = Date.now();
  const calcSpeed = (loaded: number) => {
    const elapsedSec = Math.max(0.25, (Date.now() - startTime) / 1000);
    return loaded / elapsedSec;
  };

  if (totalBytes <= SINGLE_PUT_MAX_BYTES) {
    const { uploadUrl, storageKey } = await apiPost<{
      uploadUrl: string;
      storageKey: string;
    }>(
      "/api/r2/presign-put",
      opts.idToken,
      {
        roomCode: opts.roomCode,
        fileId: opts.fileId,
        fileName: opts.file.name,
        contentType: isEncrypted ? "application/octet-stream" : originalMime,
        size: Math.max(1, totalBytes),
        isEncrypted,
      },
      opts.signal
    );

    const res = await uploadBlobViaXhr(
      uploadUrl,
      payloadBlob,
      isEncrypted ? "application/octet-stream" : originalMime,
      opts.signal,
      (loaded) => opts.onProgress(loaded, totalBytes, calcSpeed(loaded))
    );

    if (res.status < 200 || res.status >= 300) {
      await updateDoc(fileRef, { uploadStatus: "failed" }).catch(() => {});
      throw new Error(`R2 single PUT failed with status ${res.status}`);
    }

    await updateDoc(fileRef, {
      uploadStatus: "ready",
      storageKey,
    });

    const roomRef = doc(db, "rooms", opts.roomCode);
    await updateDoc(roomRef, {
      "stats.fileCount": increment(1),
      "stats.totalBytes": increment(opts.file.size),
    }).catch(() => {});

    const ev: SoraHistoryEvent = {
      id: `ev-${Date.now()}-up-${opts.fileId.slice(0, 6)}`,
      type: "upload",
      actorUid: opts.sender.uid,
      actorName: opts.sender.name,
      actorAvatar: opts.sender.avatar,
      actorAccent: opts.sender.accent,
      actorDevice: opts.sender.device,
      targetName: opts.file.name,
      fileId: opts.fileId,
      sizeBytes: opts.file.size,
      transferMode: "cloud",
      summary: `${opts.sender.name} dropped ${opts.file.name}`,
      createdAt: Date.now(),
    };
    await setDoc(doc(db, "rooms", opts.roomCode, "history", ev.id), ev);

    return { ...fileDoc, uploadStatus: "ready", storageKey };
  }

  // Multipart resumable upload (> 10 MB)
  const resumeKey = makeResumeKey(
    opts.roomCode,
    opts.file.name,
    opts.file.size,
    opts.contentHash
  );
  let record = await getResumableUpload(resumeKey);

  if (!record || record.partSize !== MULTIPART_PART_SIZE) {
    const { uploadId, storageKey } = await apiPost<{
      uploadId: string;
      storageKey: string;
    }>(
      "/api/r2/multipart/create",
      opts.idToken,
      {
        roomCode: opts.roomCode,
        fileId: opts.fileId,
        fileName: opts.file.name,
        contentType: isEncrypted ? "application/octet-stream" : originalMime,
        size: totalBytes,
        isEncrypted,
      },
      opts.signal
    );

    record = {
      key: resumeKey,
      roomCode: opts.roomCode,
      fileId: opts.fileId,
      fileName: opts.file.name,
      fileSize: opts.file.size,
      contentHash: opts.contentHash,
      storageKey,
      uploadId,
      partSize: MULTIPART_PART_SIZE,
      completedParts: [],
      updatedAt: Date.now(),
    };
    await saveResumableUpload(record);
  }

  const totalParts = Math.ceil(totalBytes / MULTIPART_PART_SIZE);
  const completedMap = new Map<number, string>();
  for (const p of record.completedParts) {
    completedMap.set(p.PartNumber, p.ETag);
  }

  const partProgress = new Map<number, number>();
  for (const pNum of completedMap.keys()) {
    const start = (pNum - 1) * MULTIPART_PART_SIZE;
    const end = Math.min(start + MULTIPART_PART_SIZE, totalBytes);
    partProgress.set(pNum, end - start);
  }

  const emitTotalProgress = () => {
    let loaded = 0;
    for (const v of partProgress.values()) loaded += v;
    opts.onProgress(loaded, totalBytes, calcSpeed(loaded));
  };
  emitTotalProgress();

  const remainingPartNumbers: number[] = [];
  for (let p = 1; p <= totalParts; p++) {
    if (!completedMap.has(p)) remainingPartNumbers.push(p);
  }

  const uploadSinglePart = async (partNumber: number) => {
    const start = (partNumber - 1) * MULTIPART_PART_SIZE;
    const end = Math.min(start + MULTIPART_PART_SIZE, totalBytes);
    const slice = payloadBlob.slice(start, end);

    for (let attempt = 0; attempt < 2; attempt++) {
      const { url } = await apiPost<{ url: string }>(
        "/api/r2/multipart/sign-part",
        opts.idToken,
        {
          roomCode: opts.roomCode,
          fileId: record!.fileId,
          storageKey: record!.storageKey,
          uploadId: record!.uploadId,
          partNumber,
        },
        opts.signal
      );

      const res = await uploadBlobViaXhr(
        url,
        slice,
        null,
        opts.signal,
        (loaded) => {
          partProgress.set(partNumber, loaded);
          emitTotalProgress();
        }
      );

      if (res.status === 403 && attempt === 0) {
        // Refresh expired presigned part URL cleanly
        continue;
      }
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`Part ${partNumber} failed with HTTP ${res.status}`);
      }

      completedMap.set(partNumber, res.etag);
      record!.completedParts = Array.from(completedMap.entries()).map(
        ([PartNumber, ETag]) => ({ PartNumber, ETag })
      );
      record!.updatedAt = Date.now();
      await saveResumableUpload(record!);
      return;
    }
  };

  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(MULTIPART_CONCURRENCY, remainingPartNumbers.length) },
    async () => {
      while (cursor < remainingPartNumbers.length) {
        if (opts.signal.aborted) {
          throw new DOMException("Upload aborted", "AbortError");
        }
        const partNumber = remainingPartNumbers[cursor++]!;
        await uploadSinglePart(partNumber);
      }
    }
  );

  try {
    await Promise.all(workers);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    await updateDoc(fileRef, { uploadStatus: "failed" }).catch(() => {});
    throw err;
  }

  const finalParts = Array.from(completedMap.entries())
    .map(([PartNumber, ETag]) => ({ PartNumber, ETag }))
    .sort((a, b) => a.PartNumber - b.PartNumber);

  await apiPost(
    "/api/r2/multipart/complete",
    opts.idToken,
    {
      roomCode: opts.roomCode,
      fileId: record.fileId,
      storageKey: record.storageKey,
      uploadId: record.uploadId,
      parts: finalParts,
    },
    opts.signal
  );

  await deleteResumableUpload(resumeKey);
  return { ...fileDoc, uploadStatus: "ready", storageKey: record.storageKey };
}
