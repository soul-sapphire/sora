import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { hashAuthKey } from "@/lib/crypto/server-password";
import { deleteR2Object } from "@/lib/r2/client";
import {
  rotatePasswordBodySchema,
  type SoraFile,
  type SoraHistoryEvent,
} from "@/lib/types/sora";

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const json = await req.json();
    const body = rotatePasswordBodySchema.parse(json);

    const { room, member } = await requireApprovedMember(
      body.roomCode,
      decoded.uid,
      { requireHost: true }
    );

    if (body.isPasswordProtected && (!body.authSalt || !body.authKey)) {
      throw new ApiError(
        400,
        "authSalt and authKey are required when enabling password protection",
        "MISSING_PASSWORD_PARAMS"
      );
    }

    const db = getAdminDb();
    const roomRef = db.collection("rooms").doc(body.roomCode);
    const now = Date.now();
    const nextKeyVersion = room.keyVersion + 1;

    const newVerifier =
      body.isPasswordProtected && body.authKey
        ? await hashAuthKey(body.authKey)
        : null;

    const batch = db.batch();
    batch.update(roomRef, {
      isPasswordProtected: body.isPasswordProtected,
      authSalt: body.isPasswordProtected ? body.authSalt : null,
      isE2EE:
        body.isE2EE !== undefined
          ? body.isE2EE
          : body.isPasswordProtected
          ? room.isE2EE
          : false,
      encSalt:
        body.encSalt !== undefined
          ? body.encSalt
          : body.isPasswordProtected
          ? room.encSalt
          : null,
      keyVersion: nextKeyVersion,
    });

    // Keep host verified on the new keyVersion
    batch.update(roomRef.collection("members").doc(decoded.uid), {
      keyVersionVerified: nextKeyVersion,
    });

    batch.set(
      db.collection("room_secrets").doc(body.roomCode),
      {
        passwordVerifier: newVerifier,
        updatedAt: now,
      },
      { merge: true }
    );

    if (body.wipeEncryptedFiles) {
      const encFilesSnap = await roomRef
        .collection("files")
        .where("isEncrypted", "==", true)
        .where("uploadStatus", "==", "ready")
        .get();

      for (const docSnap of encFilesSnap.docs) {
        const f = docSnap.data() as SoraFile;
        if (f.storageKey) {
          await deleteR2Object(f.storageKey).catch(() => {});
        }
        batch.update(docSnap.ref, {
          uploadStatus: "wiped",
          storageKey: null,
        });
      }
    }

    const event: SoraHistoryEvent = {
      id: `ev-${now}-rot`,
      type: "password_rotated",
      actorUid: decoded.uid,
      actorName: member.nickname,
      actorAvatar: member.avatarValue,
      actorAccent: member.accentColor,
      actorDevice: member.deviceLabel,
      targetName: null,
      fileId: null,
      sizeBytes: null,
      transferMode: null,
      summary: `${member.nickname} rotated the Sky password (v${nextKeyVersion})`,
      createdAt: now,
    };
    batch.set(roomRef.collection("history").doc(event.id), event);

    await batch.commit();

    return NextResponse.json({
      ok: true,
      keyVersion: nextKeyVersion,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
