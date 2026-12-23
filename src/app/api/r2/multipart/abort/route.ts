import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiError,
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { abortMultipartUpload } from "@/lib/r2/client";
import { multipartAbortBodySchema } from "@/lib/types/sora";

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const body = multipartAbortBodySchema.parse(await req.json());

    await requireApprovedMember(body.roomCode, decoded.uid);

    const expectedPrefix = `rooms/${body.roomCode}/${body.fileId}/`;
    if (!body.storageKey.startsWith(expectedPrefix)) {
      throw new ApiError(403, "Invalid storageKey prefix", "INVALID_KEY");
    }

    await abortMultipartUpload({
      storageKey: body.storageKey,
      uploadId: body.uploadId,
    }).catch(() => {});

    const db = getAdminDb();
    await db
      .collection("rooms")
      .doc(body.roomCode)
      .collection("files")
      .doc(body.fileId)
      .set({ uploadStatus: "failed" }, { merge: true });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
