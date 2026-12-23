import { NextRequest, NextResponse } from "next/server";
import {
  ApiError,
  requireApprovedMember,
  verifyBearerToken,
} from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";
import { buildStorageKey, initiateMultipartUpload } from "@/lib/r2/client";
import { multipartCreateBodySchema } from "@/lib/types/sora";

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyBearerToken(req);
    const body = multipartCreateBodySchema.parse(await req.json());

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

    const uploadId = await initiateMultipartUpload({
      storageKey,
      contentType: body.isEncrypted ? "application/octet-stream" : body.contentType,
    });

    return NextResponse.json({
      uploadId,
      storageKey,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
