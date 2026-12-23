import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { getServerEnv } from "@/lib/env";
import { handleApiError } from "@/lib/api/error-response";
import { ApiError } from "@/lib/firebase/auth-helpers";
import { verifyBearerSecret } from "@/lib/crypto/server-password";
import { deleteR2Object, deleteR2Prefix } from "@/lib/r2/client";
import type { SoraFile, SoraRoom } from "@/lib/types/sora";

async function runCleanup(req: NextRequest) {
  const env = getServerEnv();
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  if (!verifyBearerSecret(token, env.CRON_SECRET)) {
    throw new ApiError(401, "Unauthorized cron invocation", "UNAUTHORIZED");
  }

  const db = getAdminDb();
  const now = Date.now();
  let roomsSwept = 0;
  let filesSwept = 0;
  let burnedSwept = 0;

  // 1. Sweep expired rooms
  const expiredRoomsSnap = await db
    .collection("rooms")
    .where("expiresAt", "<=", now)
    .limit(50)
    .get();

  for (const roomDoc of expiredRoomsSnap.docs) {
    const room = roomDoc.data() as SoraRoom;
    if (!room.expiresAt || room.expiresAt > now) continue;

    await deleteR2Prefix(`rooms/${room.code}/`).catch(() => {});

    const filesSnap = await roomDoc.ref.collection("files").get();
    const batch = db.batch();
    for (const fDoc of filesSnap.docs) {
      batch.update(fDoc.ref, {
        uploadStatus: "expired",
        storageKey: null,
      });
    }
    batch.delete(roomDoc.ref);
    batch.delete(db.collection("room_secrets").doc(room.code));
    await batch.commit();
    roomsSwept++;
  }

  // 2. Sweep expired unpinned files & deferred burn-after-N deletions
  const expiredFilesSnap = await db
    .collectionGroup("files")
    .where("expiresAt", "<=", now)
    .limit(100)
    .get();

  for (const fDoc of expiredFilesSnap.docs) {
    const file = fDoc.data() as SoraFile;
    if (file.pinned) continue;
    if (file.uploadStatus === "ready" && file.storageKey) {
      await deleteR2Object(file.storageKey).catch(() => {});
      await fDoc.ref.update({
        uploadStatus: "expired",
        storageKey: null,
      });
      filesSwept++;
    }
  }

  const burnedFilesSnap = await db
    .collectionGroup("files")
    .where("pendingDeleteAfter", "<=", now)
    .limit(100)
    .get();

  for (const fDoc of burnedFilesSnap.docs) {
    const file = fDoc.data() as SoraFile;
    if (file.storageKey) {
      await deleteR2Object(file.storageKey).catch(() => {});
    }
    await fDoc.ref.update({
      storageKey: null,
      pendingDeleteAfter: null,
    });
    burnedSwept++;
  }

  return NextResponse.json({
    ok: true,
    roomsSwept,
    filesSwept,
    burnedSwept,
    timestamp: now,
  });
}

export async function GET(req: NextRequest) {
  try {
    return await runCleanup(req);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    return await runCleanup(req);
  } catch (err) {
    return handleApiError(err);
  }
}
