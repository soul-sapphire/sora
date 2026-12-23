"use client";

import JSZip from "jszip";
import { decryptResponseToBlob } from "@/lib/crypto/e2ee";
import type { SoraFile } from "@/lib/types/sora";

export interface ZipProgress {
  completedFiles: number;
  totalFiles: number;
  percent: number;
  currentFileName: string;
}

export async function buildAndDownloadZip(params: {
  roomCode: string;
  files: SoraFile[];
  zipFileName: string;
  idToken: string;
  e2eeKey: CryptoKey | null;
  onProgress?: (progress: ZipProgress) => void;
}): Promise<void> {
  const zip = new JSZip();
  const readyFiles = params.files.filter((f) => f.uploadStatus === "ready" && f.storageKey);
  if (readyFiles.length === 0) {
    throw new Error("No downloadable cloud files available to zip.");
  }

  let completed = 0;
  for (const file of readyFiles) {
    params.onProgress?.({
      completedFiles: completed,
      totalFiles: readyFiles.length,
      percent: Math.round((completed / readyFiles.length) * 85),
      currentFileName: file.name,
    });

    if (file.isEncrypted && !params.e2eeKey) {
      throw new Error(
        `Cannot bundle encrypted file "${file.name}" without the Sealed Sky password.`
      );
    }

    const res = await fetch("/api/r2/presign-get", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.idToken}`,
      },
      body: JSON.stringify({
        roomCode: params.roomCode,
        fileId: file.id,
        preview: false,
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Failed to get download URL for ${file.name}`);
    }

    const { url } = (await res.json()) as { url: string };
    const fileRes = await fetch(url);
    if (!fileRes.ok) {
      throw new Error(`Failed to fetch ${file.name} from R2`);
    }

    let blob: Blob;
    if (file.isEncrypted && params.e2eeKey) {
      blob = await decryptResponseToBlob(
        fileRes,
        params.e2eeKey,
        file.originalMimeType
      );
    } else {
      blob = await fileRes.blob();
    }

    const entryPath = file.relativePath || file.name;
    zip.file(entryPath, blob);
    completed++;
  }

  const zipBlob = await zip.generateAsync(
    { type: "blob", compression: "DEFLATE", compressionOptions: { level: 5 } },
    (meta) => {
      params.onProgress?.({
        completedFiles: readyFiles.length,
        totalFiles: readyFiles.length,
        percent: Math.round(85 + meta.percent * 0.15),
        currentFileName: "Compressing archive...",
      });
    }
  );

  const blobUrl = URL.createObjectURL(zipBlob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = params.zipFileName.endsWith(".zip")
    ? params.zipFileName
    : `${params.zipFileName}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
}
