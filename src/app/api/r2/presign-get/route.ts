import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { createPresignedGetUrl } from "@/lib/r2/client";
import { formatExactTimestamp } from "@/lib/utils/format";
import {
  presignGetBodySchema,
  type SoraFile,
  type SoraHistoryEvent,
} from "@/lib/types/sora";

const BURN_GRACE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes for final download to finish

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const body = presignGetBodySchema.parse(await req.json());

    const { member } = await requireApprovedMember(body.roomCode, decoded.uid);

    const db = getAdminDb();
    const roomRef = db.collection("rooms").doc(body.roomCode);
    const fileRef = roomRef.collection("files").doc(body.fileId);

    const txResult = await db.runTransaction(async (tx) => {
      const fileSnap = await tx.get(fileRef);
      if (!fileSnap.exists) {
        throw new ApiError(404, "File not found", "FILE_NOT_FOUND");
      }

      const file = fileSnap.data() as SoraFile;
      const now = Date.now();

      if (file.uploadStatus !== "ready" || !file.storageKey) {
        throw new ApiError(
          410,
          file.burnRedacted
            ? "This Drift file has already been claimed & wiped"
            : "This file is no longer available",
          "FILE_UNAVAILABLE"
        );
      }

      if (file.expiresAt && file.expiresAt < now) {
        tx.update(fileRef, { uploadStatus: "expired" });
        throw new ApiError(410, "This Drift file has expired", "FILE_EXPIRED");
      }

      const nextCount = (file.downloadCount ?? 0) + 1;
      const reachedLimit =
        file.maxDownloads !== null &&
        file.maxDownloads !== undefined &&
        nextCount >= file.maxDownloads;

      if (
        file.maxDownloads !== null &&
        file.maxDownloads !== undefined &&
        (file.downloadCount ?? 0) >= file.maxDownloads
      ) {
        throw new ApiError(
          410,
          "Download limit reached — file has been wiped",
          "BURN_LIMIT_REACHED"
        );
      }

      // Only increment downloadCount for actual downloads (or first view if burn-after-N)
      const updatePayload: Partial<SoraFile> = {
        downloadCount: nextCount,
      };

      if (reachedLimit) {
        updatePayload.uploadStatus = "wiped";
        updatePayload.burnRedacted = true;
        updatePayload.claimedByName = member.nickname;
        updatePayload.claimedAt = now;
        updatePayload.pendingDeleteAfter = now + BURN_GRACE_WINDOW_MS;
      }

      tx.update(fileRef, updatePayload);

      const ev: SoraHistoryEvent = {
        id: `ev-${now}-dl-${body.fileId.slice(0, 6)}-${nextCount}`,
        type: reachedLimit ? "burn_wiped" : "download",
        actorUid: decoded.uid,
        actorName: member.nickname,
        actorAvatar: member.avatarValue,
        actorAccent: member.accentColor,
        actorDevice: member.deviceLabel,
        targetName: file.name,
        fileId: file.id,
        sizeBytes: file.size,
        transferMode: file.transferMode,
        summary: reachedLimit
          ? `File claimed & wiped by ${member.nickname} at ${formatExactTimestamp(now)}`
          : `${member.nickname} downloaded ${file.name}`,
        createdAt: now,
      };

      tx.set(roomRef.collection("history").doc(ev.id), ev);

      return {
        file,
        reachedLimit,
      };
    });

    const url = await createPresignedGetUrl({
      storageKey: txResult.file.storageKey!,
      fileName: txResult.file.name,
      mimeType: txResult.file.isEncrypted
        ? "application/octet-stream"
        : txResult.file.mimeType,
      preview: body.preview && !txResult.file.isEncrypted,
      expiresInSeconds: 600,
    });

    return NextResponse.json({
      url,
      expiresIn: 600,
      burnedAfterThis: txResult.reachedLimit,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
