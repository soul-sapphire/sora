import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getServerEnv } from "@/lib/env";

let r2ClientInstance: S3Client | null = null;

export function getR2Client(): S3Client {
  if (r2ClientInstance) return r2ClientInstance;
  const env = getServerEnv();
  r2ClientInstance = new S3Client({
    region: "auto",
    endpoint: env.R2_ENDPOINT,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
  });
  return r2ClientInstance;
}

export function sanitizeFileName(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? "file";
  const cleaned = base
    .replace(/[\x00-\x1f\x7f]/g, "")
    .replace(/\.\./g, "_")
    .replace(/[<>:"|?*]/g, "_")
    .trim();
  if (!cleaned) return "file";
  return cleaned.slice(0, 180);
}

export function buildStorageKey(
  roomCode: string,
  fileId: string,
  fileName: string
): string {
  const safeName = sanitizeFileName(fileName);
  return `rooms/${roomCode}/${fileId}/${safeName}`;
}

const SAFE_INLINE_PREVIEW_PREFIXES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "video/",
  "audio/",
  "application/pdf",
  "text/plain",
];

export function isSafeInlineMimeType(mimeType: string): boolean {
  const normalized = mimeType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (normalized === "image/svg+xml" || normalized === "text/html") {
    return false;
  }
  return SAFE_INLINE_PREVIEW_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? normalized.startsWith(prefix) : normalized === prefix
  );
}

export async function createPresignedPutUrl(params: {
  storageKey: string;
  contentType: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const env = getServerEnv();
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: params.storageKey,
    ContentType: params.contentType,
  });
  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 600,
  });
}

export async function createPresignedGetUrl(params: {
  storageKey: string;
  fileName: string;
  mimeType: string;
  preview: boolean;
  expiresInSeconds?: number;
}): Promise<string> {
  const env = getServerEnv();
  const client = getR2Client();
  const safeName = sanitizeFileName(params.fileName).replace(/"/g, "'");
  const canInline = params.preview && isSafeInlineMimeType(params.mimeType);
  const disposition = canInline
    ? `inline; filename="${safeName}"`
    : `attachment; filename="${safeName}"`;

  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: params.storageKey,
    ResponseContentDisposition: disposition,
  });
  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 600,
  });
}

export async function initiateMultipartUpload(params: {
  storageKey: string;
  contentType: string;
}): Promise<string> {
  const env = getServerEnv();
  const client = getR2Client();
  const res = await client.send(
    new CreateMultipartUploadCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: params.storageKey,
      ContentType: params.contentType,
    })
  );
  if (!res.UploadId) {
    throw new Error("R2 did not return an UploadId for multipart upload");
  }
  return res.UploadId;
}

export async function createPresignedUploadPartUrl(params: {
  storageKey: string;
  uploadId: string;
  partNumber: number;
  expiresInSeconds?: number;
}): Promise<string> {
  const env = getServerEnv();
  const client = getR2Client();
  const command = new UploadPartCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: params.storageKey,
    UploadId: params.uploadId,
    PartNumber: params.partNumber,
  });
  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 900,
  });
}

export async function completeMultipartUpload(params: {
  storageKey: string;
  uploadId: string;
  parts: { PartNumber: number; ETag: string }[];
}): Promise<void> {
  const env = getServerEnv();
  const client = getR2Client();
  const sorted = [...params.parts].sort((a, b) => a.PartNumber - b.PartNumber);
  await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: params.storageKey,
      UploadId: params.uploadId,
      MultipartUpload: {
        Parts: sorted,
      },
    })
  );
}

export async function abortMultipartUpload(params: {
  storageKey: string;
  uploadId: string;
}): Promise<void> {
  const env = getServerEnv();
  const client = getR2Client();
  await client.send(
    new AbortMultipartUploadCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: params.storageKey,
      UploadId: params.uploadId,
    })
  );
}

export async function deleteR2Object(storageKey: string): Promise<void> {
  const env = getServerEnv();
  const client = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: storageKey,
    })
  );
}

export async function deleteR2Prefix(prefix: string): Promise<number> {
  const env = getServerEnv();
  const client = getR2Client();
  let deleted = 0;
  let continuationToken: string | undefined;

  do {
    const listRes = await client.send(
      new ListObjectsV2Command({
        Bucket: env.R2_BUCKET_NAME,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      })
    );

    const objects = listRes.Contents?.map((obj) => ({ Key: obj.Key! })).filter(
      (o) => Boolean(o.Key)
    );

    if (objects && objects.length > 0) {
      await client.send(
        new DeleteObjectsCommand({
          Bucket: env.R2_BUCKET_NAME,
          Delete: { Objects: objects, Quiet: true },
        })
      );
      deleted += objects.length;
    }

    continuationToken = listRes.IsTruncated
      ? listRes.NextContinuationToken
      : undefined;
  } while (continuationToken);

  return deleted;
}
