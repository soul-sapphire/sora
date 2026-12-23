import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { z } from "zod";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { hashPairingToken } from "@/lib/crypto/server-password";
import { roomCodeSchema } from "@/lib/types/sora";

const bodySchema = z.object({
  roomCode: roomCodeSchema,
});

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const body = bodySchema.parse(await req.json());

    const { room } = await requireApprovedMember(body.roomCode, decoded.uid, {
      requireHost: true,
    });

    if (room.visibility !== "personal") {
      throw new ApiError(
        400,
        "Pairing tokens are only available for My Sky personal rooms",
        "NOT_PERSONAL_SKY"
      );
    }

    const token = randomBytes(24).toString("base64url");
    const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes

    const db = getAdminDb();
    await db
      .collection("room_secrets")
      .doc(body.roomCode)
      .set(
        {
          mySkyPairingTokenHash: hashPairingToken(token),
          mySkyPairingExpiresAt: expiresAt,
          updatedAt: Date.now(),
        },
        { merge: true }
      );

    return NextResponse.json({
      token,
      expiresAt,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
