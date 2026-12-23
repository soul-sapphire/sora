import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { deleteR2Object } from "@/lib/r2/client";
import {
  deleteFileBodySchema,
  type SoraFile,
  type SoraHistoryEvent,
} from "@/lib/types/sora";

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const body = deleteFileBodySchema.parse(await req.json());

    const { member } = await requireApprovedMember(body.roomCode, decoded.uid);

    const db = getAdminDb();
    const roomRef = db.collection("rooms").doc(body.roomCode);
    const fileRef = roomRef.collection("files").doc(body.fileId);
    const fileSnap = await fileRef.get();

    if (!fileSnap.exists) {
      throw new ApiError(404, "File not found", "FILE_NOT_FOUND");
    }

    const file = fileSnap.data() as SoraFile;
    if (file.senderUid !== decoded.uid && member.role !== "host") {
      throw new ApiError(
        403,
        "Only the uploader or Sky host can delete this file",
        "FORBIDDEN"
      );
    }

    if (file.storageKey) {
      await deleteR2Object(file.storageKey).catch(() => {});
    }

    const now = Date.now();
    const batch = db.batch();
    batch.delete(fileRef);

    if (file.uploadStatus === "ready") {
      batch.update(roomRef, {
        "stats.fileCount": FieldValue.increment(-1),
        "stats.totalBytes": FieldValue.increment(-file.size),
      });
    }

    const ev: SoraHistoryEvent = {
      id: `ev-${now}-del-${body.fileId.slice(0, 6)}`,
      type: "delete",
      actorUid: decoded.uid,
      actorName: member.nickname,
      actorAvatar: member.avatarValue,
      actorAccent: member.accentColor,
      actorDevice: member.deviceLabel,
      targetName: file.name,
      fileId: file.id,
      sizeBytes: file.size,
      transferMode: file.transferMode,
      summary: `${member.nickname} removed ${file.name}`,
      createdAt: now,
    };
    batch.set(roomRef.collection("history").doc(ev.id), ev);

    await batch.commit();

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
