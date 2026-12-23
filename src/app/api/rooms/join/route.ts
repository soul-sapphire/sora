import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { ApiError, verifyBearerToken } from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { hashPairingToken, verifyAuthKey } from "@/lib/crypto/server-password";
import {
  joinRoomBodySchema,
  type SoraHistoryEvent,
  type SoraMember,
  type SoraRoom,
} from "@/lib/types/sora";

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const json = await req.json();
    const body = joinRoomBodySchema.parse(json);

    const db = getAdminDb();
    const roomRef = db.collection("rooms").doc(body.roomCode);
    const roomSnap = await roomRef.get();

    if (!roomSnap.exists) {
      throw new ApiError(404, "Sky not found", "ROOM_NOT_FOUND");
    }

    const room = roomSnap.data() as SoraRoom;

    if (room.expiresAt && room.expiresAt < Date.now()) {
      throw new ApiError(410, "This Sky has expired", "ROOM_EXPIRED");
    }

    const memberRef = roomRef.collection("members").doc(decoded.uid);
    const existingMemberSnap = await memberRef.get();
    const existingMember = existingMemberSnap.exists
      ? (existingMemberSnap.data() as SoraMember)
      : null;

    if (existingMember?.status === "kicked") {
      throw new ApiError(403, "You have been removed from this Sky", "KICKED");
    }

    const isCreator = room.creatorUid === decoded.uid;

    // Check personal My Sky pairing token if provided
    let pairedViaToken = false;
    if (body.pairingToken) {
      const secretSnap = await db.collection("room_secrets").doc(body.roomCode).get();
      const secretData = secretSnap.data() as
        | {
            mySkyPairingTokenHash?: string | null;
            mySkyPairingExpiresAt?: number | null;
          }
        | undefined;
      if (
        secretData?.mySkyPairingTokenHash &&
        secretData.mySkyPairingExpiresAt &&
        secretData.mySkyPairingExpiresAt > Date.now() &&
        hashPairingToken(body.pairingToken) === secretData.mySkyPairingTokenHash
      ) {
        pairedViaToken = true;
      } else {
        throw new ApiError(
          403,
          "Pairing QR code is invalid or expired. Generate a fresh one on your primary device.",
          "INVALID_PAIRING_TOKEN"
        );
      }
    }

    if (room.visibility === "personal" && !isCreator && !pairedViaToken && !existingMember) {
      throw new ApiError(
        403,
        "This personal My Sky requires a pairing QR link from the owner.",
        "PERSONAL_SKY_LOCKED"
      );
    }

    if (room.rules.locked && !existingMember && !isCreator && !pairedViaToken) {
      throw new ApiError(
        403,
        "This Sky is currently locked by the host",
        "ROOM_LOCKED"
      );
    }

    // Verify password if room is protected and member doesn't already match keyVersion
    let keyVersionVerified = existingMember?.keyVersionVerified ?? 0;
    if (room.isPasswordProtected) {
      const alreadyVerified =
        existingMember?.status === "approved" &&
        existingMember.keyVersionVerified === room.keyVersion;

      if (!alreadyVerified && !pairedViaToken) {
        if (!body.authKey) {
          throw new ApiError(
            401,
            "Password required to enter this Sealed Sky",
            "PASSWORD_REQUIRED"
          );
        }
        const secretSnap = await db.collection("room_secrets").doc(body.roomCode).get();
        const verifier = secretSnap.data()?.passwordVerifier as string | undefined;
        if (!verifier) {
          throw new ApiError(500, "Room password verifier missing", "VERIFIER_MISSING");
        }
        const ok = await verifyAuthKey(body.authKey, verifier);
        if (!ok) {
          throw new ApiError(401, "Incorrect Sky password", "INVALID_PASSWORD");
        }
        keyVersionVerified = room.keyVersion;
      } else if (pairedViaToken) {
        keyVersionVerified = room.keyVersion;
      }
    } else {
      keyVersionVerified = room.keyVersion;
    }

    const now = Date.now();
    const role: SoraMember["role"] = isCreator
      ? "host"
      : existingMember?.role ?? "member";

    let status: SoraMember["status"] = "approved";
    if (existingMember?.status === "pending" && !isCreator && !pairedViaToken) {
      status = "pending";
    } else if (!existingMember && room.rules.requireApproval && !isCreator && !pairedViaToken) {
      status = "pending";
    }

    const memberDoc: SoraMember = {
      uid: decoded.uid,
      nickname: body.nickname,
      avatarType: body.avatarType,
      avatarValue: body.avatarValue,
      accentColor: body.accentColor,
      deviceLabel: body.deviceLabel,
      role,
      status,
      keyVersionVerified,
      joinedAt: existingMember?.joinedAt ?? now,
      lastSeenAt: now,
    };

    const batch = db.batch();
    batch.set(memberRef, memberDoc, { merge: true });

    if (!existingMember && status === "approved") {
      const joinEvent: SoraHistoryEvent = {
        id: `ev-${now}-${decoded.uid.slice(0, 6)}`,
        type: "join",
        actorUid: decoded.uid,
        actorName: body.nickname,
        actorAvatar: body.avatarValue,
        actorAccent: body.accentColor,
        actorDevice: body.deviceLabel,
        targetName: null,
        fileId: null,
        sizeBytes: null,
        transferMode: null,
        summary: `${body.nickname} joined from ${body.deviceLabel}`,
        createdAt: now,
      };
      batch.set(roomRef.collection("history").doc(joinEvent.id), joinEvent);
    }

    await batch.commit();

    return NextResponse.json({
      room,
      member: memberDoc,
      requiresApproval: status === "pending",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
