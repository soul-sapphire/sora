import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { completeMultipartUpload } from "@/lib/r2/client";
import {
  multipartCompleteBodySchema,
  type SoraFile,
  type SoraHistoryEvent,
} from "@/lib/types/sora";

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const body = multipartCompleteBodySchema.parse(await req.json());

    const { member } = await requireApprovedMember(body.roomCode, decoded.uid);

    const expectedPrefix = `rooms/${body.roomCode}/${body.fileId}/`;
    if (!body.storageKey.startsWith(expectedPrefix)) {
      throw new ApiError(403, "Invalid storageKey prefix", "INVALID_KEY");
    }

    await completeMultipartUpload({
      storageKey: body.storageKey,
      uploadId: body.uploadId,
      parts: body.parts,
    });

    const db = getAdminDb();
    const roomRef = db.collection("rooms").doc(body.roomCode);
    const fileRef = roomRef.collection("files").doc(body.fileId);
    const fileSnap = await fileRef.get();

    if (fileSnap.exists) {
      const fileData = fileSnap.data() as SoraFile;
      const now = Date.now();
      const batch = db.batch();
      batch.update(fileRef, {
        uploadStatus: "ready",
        storageKey: body.storageKey,
      });
      if (fileData.uploadStatus !== "ready") {
        batch.update(roomRef, {
          "stats.fileCount": FieldValue.increment(1),
          "stats.totalBytes": FieldValue.increment(fileData.size),
        });
        const ev: SoraHistoryEvent = {
          id: `ev-${now}-up-${body.fileId.slice(0, 6)}`,
          type: "upload",
          actorUid: decoded.uid,
          actorName: member.nickname,
          actorAvatar: member.avatarValue,
          actorAccent: member.accentColor,
          actorDevice: member.deviceLabel,
          targetName: fileData.name,
          fileId: body.fileId,
          sizeBytes: fileData.size,
          transferMode: "cloud",
          summary: `${member.nickname} dropped ${fileData.name}`,
          createdAt: now,
        };
        batch.set(roomRef.collection("history").doc(ev.id), ev);
      }
      await batch.commit();
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
