import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { deleteR2Prefix } from "@/lib/r2/client";
import { wipeRoomBodySchema, type SoraHistoryEvent } from "@/lib/types/sora";

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const json = await req.json();
    const body = wipeRoomBodySchema.parse(json);

    const { member } = await requireApprovedMember(body.roomCode, decoded.uid, {
      requireHost: true,
    });

    const deletedR2Count = await deleteR2Prefix(`rooms/${body.roomCode}/`);

    const db = getAdminDb();
    const roomRef = db.collection("rooms").doc(body.roomCode);
    const now = Date.now();

    const filesSnap = await roomRef.collection("files").get();
    let batch = db.batch();
    let ops = 0;

    const commitIfFull = async () => {
      if (ops >= 400) {
        await batch.commit();
        batch = db.batch();
        ops = 0;
      }
    };

    for (const docSnap of filesSnap.docs) {
      batch.update(docSnap.ref, {
        uploadStatus: "wiped",
        storageKey: null,
      });
      ops++;
      await commitIfFull();
    }

    if (body.clearScratchpad) {
      const notesSnap = await roomRef.collection("scratchpad").get();
      for (const n of notesSnap.docs) {
        batch.delete(n.ref);
        ops++;
        await commitIfFull();
      }
    }

    if (body.clearBounties) {
      const bountiesSnap = await roomRef.collection("bounties").get();
      for (const b of bountiesSnap.docs) {
        batch.delete(b.ref);
        ops++;
        await commitIfFull();
      }
    }

    batch.update(roomRef, {
      "stats.fileCount": 0,
      "stats.totalBytes": 0,
    });
    ops++;

    const wipeEvent: SoraHistoryEvent = {
      id: `ev-${now}-wipe`,
      type: "delete",
      actorUid: decoded.uid,
      actorName: member.nickname,
      actorAvatar: member.avatarValue,
      actorAccent: member.accentColor,
      actorDevice: member.deviceLabel,
      targetName: "All Sky Contents",
      fileId: null,
      sizeBytes: null,
      transferMode: null,
      summary: `${member.nickname} wiped all contents from the Sky (${deletedR2Count} objects removed)`,
      createdAt: now,
    };
    batch.set(roomRef.collection("history").doc(wipeEvent.id), wipeEvent);

    await batch.commit();

    return NextResponse.json({
      ok: true,
      deletedR2Count,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
