"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";

export interface ResumableUploadRecord {
  key: string; // `${roomCode}:${fileFingerprint}`
  roomCode: string;
  fileId: string;
  fileName: string;
  fileSize: number;
  contentHash: string;
  storageKey: string;
  uploadId: string;
  partSize: number;
  completedParts: { PartNumber: number; ETag: string }[];
  updatedAt: number;
}

export interface StagedSharePayload {
  id: string;
  title: string;
  text: string;
  url: string;
  files: {
    name: string;
    type: string;
    size: number;
    blob: Blob;
  }[];
  createdAt: number;
}

interface SoraDB extends DBSchema {
  multipartUploads: {
    key: string;
    value: ResumableUploadRecord;
    indexes: { "by-room": string };
  };
  shareStaging: {
    key: string;
    value: StagedSharePayload;
  };
}

let dbPromise: Promise<IDBPDatabase<SoraDB>> | null = null;

function getDb(): Promise<IDBPDatabase<SoraDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SoraDB>("sora-vault-db", 1, {
      upgrade(db) {
        const uploadStore = db.createObjectStore("multipartUploads", {
          keyPath: "key",
        });
        uploadStore.createIndex("by-room", "roomCode");
        db.createObjectStore("shareStaging", { keyPath: "id" });
      },
    });
  }
  return dbPromise;
}

export function makeResumeKey(
  roomCode: string,
  fileName: string,
  fileSize: number,
  contentHash: string
): string {
  return `${roomCode}:${fileName}:${fileSize}:${contentHash}`;
}

export async function getResumableUpload(
  key: string
): Promise<ResumableUploadRecord | undefined> {
  const db = await getDb();
  return db.get("multipartUploads", key);
}

export async function saveResumableUpload(
  record: ResumableUploadRecord
): Promise<void> {
  const db = await getDb();
  await db.put("multipartUploads", record);
}

export async function deleteResumableUpload(key: string): Promise<void> {
  const db = await getDb();
  await db.delete("multipartUploads", key);
}

export async function getLatestStagedShare(): Promise<StagedSharePayload | null> {
  const db = await getDb();
  const all = await db.getAll("shareStaging");
  if (all.length === 0) return null;
  all.sort((a, b) => b.createdAt - a.createdAt);
  return all[0] ?? null;
}

export async function clearStagedShare(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("shareStaging", id);
}
