import { NextRequest, NextResponse } from "next/server";
import {
  ApiError,
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { buildStorageKey, createPresignedPutUrl } from "@/lib/r2/client";
import { presignPutBodySchema } from "@/lib/types/sora";

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const body = presignPutBodySchema.parse(await req.json());

    const { room, member } = await requireApprovedMember(
      body.roomCode,
      decoded.uid
    );

    if ((room.rules.viewOnly || !room.rules.allowUpload) && member.role !== "host") {
      throw new ApiError(
        403,
        "Uploads are disabled in this Sky",
        "UPLOAD_DISABLED"
      );
    }

    const storageKey = buildStorageKey(
      body.roomCode,
      body.fileId,
      body.isEncrypted ? `${body.fileName}.soraenc` : body.fileName
    );

    const uploadUrl = await createPresignedPutUrl({
      storageKey,
      contentType: body.isEncrypted ? "application/octet-stream" : body.contentType,
      expiresInSeconds: 600,
    });

    return NextResponse.json({
      uploadUrl,
      storageKey,
      expiresIn: 600,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
