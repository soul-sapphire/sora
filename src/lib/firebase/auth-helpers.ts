import { NextRequest } from "next/server";
import type { DecodedIdToken } from "firebase-admin/auth";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import type { SoraMember, SoraRoom } from "@/lib/types/sora";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function verifyBearerToken(
  req: NextRequest
): Promise<DecodedIdToken> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new ApiError(401, "Missing or invalid Authorization header", "UNAUTHORIZED");
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new ApiError(401, "Empty bearer token", "UNAUTHORIZED");
  }
  try {
    return await getAdminAuth().verifyIdToken(token);
  } catch {
    throw new ApiError(401, "Invalid or expired authentication token", "INVALID_TOKEN");
  }
}

export async function requireApprovedMember(
  roomCode: string,
  uid: string,
  options?: { requireHost?: boolean }
): Promise<{ room: SoraRoom; member: SoraMember }> {
  const db = getAdminDb();
  const roomRef = db.collection("rooms").doc(roomCode);
  const memberRef = roomRef.collection("members").doc(uid);

  const [roomSnap, memberSnap] = await Promise.all([
    roomRef.get(),
    memberRef.get(),
  ]);

  if (!roomSnap.exists) {
    throw new ApiError(404, "Sky not found", "ROOM_NOT_FOUND");
  }
  const room = roomSnap.data() as SoraRoom;

  if (room.expiresAt && room.expiresAt < Date.now()) {
    throw new ApiError(410, "This Sky has expired", "ROOM_EXPIRED");
  }

  if (!memberSnap.exists) {
    throw new ApiError(403, "You are not a member of this Sky", "NOT_MEMBER");
  }
  const member = memberSnap.data() as SoraMember;

  if (member.status === "kicked") {
    throw new ApiError(403, "You have been removed from this Sky", "KICKED");
  }
  if (member.status !== "approved") {
    throw new ApiError(403, "Waiting for host approval", "PENDING_APPROVAL");
  }
  if (
    room.isPasswordProtected &&
    member.keyVersionVerified !== room.keyVersion
  ) {
    throw new ApiError(
      403,
      "Sky password verification required or outdated",
      "PASSWORD_REQUIRED"
    );
  }
  if (options?.requireHost && member.role !== "host") {
    throw new ApiError(403, "Only the Sky host can perform this action", "HOST_ONLY");
  }

  return { room, member };
}
