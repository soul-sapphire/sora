import { NextRequest, NextResponse } from "next/server";
import {
  ApiError,
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { createPresignedUploadPartUrl } from "@/lib/r2/client";
import { multipartSignPartBodySchema } from "@/lib/types/sora";

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const body = multipartSignPartBodySchema.parse(await req.json());

    await requireApprovedMember(body.roomCode, decoded.uid);

    const expectedPrefix = `rooms/${body.roomCode}/${body.fileId}/`;
    if (!body.storageKey.startsWith(expectedPrefix)) {
      throw new ApiError(403, "Invalid storageKey prefix", "INVALID_KEY");
    }

    const url = await createPresignedUploadPartUrl({
      storageKey: body.storageKey,
      uploadId: body.uploadId,
      partNumber: body.partNumber,
      expiresInSeconds: 900,
    });

    return NextResponse.json({ url, expiresIn: 900 });
  } catch (err) {
    return handleApiError(err);
  }
}
