import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { ApiError, verifyBearerToken } from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { hashAuthKey } from "@/lib/crypto/server-password";
import { generateRoomCode } from "@/lib/utils/room-code";
import {
  createRoomBodySchema,
  type ExpiryPreset,
  type SoraHistoryEvent,
  type SoraMember,
  type SoraRoom,
} from "@/lib/types/sora";

function computeExpiryMs(preset: ExpiryPreset): number | null {
  const now = Date.now();
  switch (preset) {
    case "1h":
      return now + 60 * 60 * 1000;
    case "24h":
      return now + 24 * 60 * 60 * 1000;
    case "7d":
      return now + 7 * 24 * 60 * 60 * 1000;
    case "never":
      return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const json = await req.json();
    const body = createRoomBodySchema.parse(json);

    if (body.isPasswordProtected && (!body.authSalt || !body.authKey)) {
      throw new ApiError(
        400,
        "Password-protected Sky requires authSalt and authKey",
        "MISSING_PASSWORD_PARAMS"
      );
    }
    if (body.isE2EE && (!body.isPasswordProtected || !body.encSalt)) {
      throw new ApiError(
        400,
        "Zero-Knowledge E2EE requires password protection and encSalt",
        "MISSING_E2EE_PARAMS"
      );
    }

    const db = getAdminDb();

    // Generate collision-resistant room code
    let code = body.code ?? generateRoomCode();
    let attempts = 0;
    while (attempts < 5) {
      const existing = await db.collection("rooms").doc(code).get();
      if (!existing.exists) break;
      if (body.code) {
        throw new ApiError(409, "That Sky code is already taken", "CODE_TAKEN");
      }
      code = generateRoomCode();
      attempts++;
    }

    const now = Date.now();
    const expiresAt =
      body.visibility === "personal" ? null : computeExpiryMs(body.expiryPreset);

    const passwordVerifier =
      body.isPasswordProtected && body.authKey
        ? await hashAuthKey(body.authKey)
        : null;

    const roomDoc: SoraRoom = {
      code,
      name: body.name,
      description: body.description,
      tags: body.tags.length > 0 ? body.tags : ["General"],
      visibility: body.visibility,
      creatorUid: decoded.uid,
      creatorName: body.nickname,
      creatorAvatar: body.avatarValue,
      createdAt: now,
      expiresAt,
      isPasswordProtected: body.isPasswordProtected,
      authSalt: body.isPasswordProtected ? body.authSalt : null,
      isE2EE: body.isE2EE,
      encSalt: body.isE2EE ? body.encSalt : null,
      keyVersion: 1,
      rules: {
        allowUpload: true,
        viewOnly: false,
        requireApproval: body.requireApproval,
        locked: false,
      },
      stats: {
        fileCount: 0,
        totalBytes: 0,
        activeMemberCount: 1,
      },
      watchParty: {
        activeFileId: null,
        isPlaying: false,
        currentTime: 0,
        playbackRate: 1,
        hostUid: null,
        updatedAt: now,
      },
    };

    const hostMember: SoraMember = {
      uid: decoded.uid,
      nickname: body.nickname,
      avatarType: body.avatarType,
      avatarValue: body.avatarValue,
      accentColor: body.accentColor,
      deviceLabel: body.deviceLabel,
      role: "host",
      status: "approved",
      keyVersionVerified: 1,
      joinedAt: now,
      lastSeenAt: now,
    };

    const joinEvent: SoraHistoryEvent = {
      id: `ev-${now}-${decoded.uid.slice(0, 6)}`,
      type: "join",
      actorUid: decoded.uid,
      actorName: body.nickname,
      actorAvatar: body.avatarValue,
      actorAccent: body.accentColor,
      actorDevice: body.deviceLabel,
      targetName: body.name,
      fileId: null,
      sizeBytes: null,
      transferMode: null,
      summary: `${body.nickname} opened this Sky`,
      createdAt: now,
    };

    const batch = db.batch();
    const roomRef = db.collection("rooms").doc(code);
    batch.set(roomRef, roomDoc);
    batch.set(roomRef.collection("members").doc(decoded.uid), hostMember);
    batch.set(roomRef.collection("history").doc(joinEvent.id), joinEvent);

    if (passwordVerifier) {
      batch.set(db.collection("room_secrets").doc(code), {
        passwordVerifier,
        mySkyPairingTokenHash: null,
        mySkyPairingExpiresAt: null,
        updatedAt: now,
      });
    }

    if (body.visibility === "personal") {
      batch.set(
        db.collection("users").doc(decoded.uid),
        { mySkyRoomCode: code, updatedAt: now },
        { merge: true }
      );
    }

    await batch.commit();

    return NextResponse.json({ room: roomDoc, member: hostMember }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
