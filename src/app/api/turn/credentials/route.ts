import { NextRequest, NextResponse } from "next/server";
import { verifyBearerToken } from "@/lib/firebase/auth-helpers";
import { handleApiError } from "@/lib/api/error-response";

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export async function GET(req: NextRequest) {
  try {
    await verifyBearerToken(req);

    const turnKeyId = process.env.CF_TURN_KEY_ID;
    const turnApiToken = process.env.CF_TURN_API_TOKEN;

    if (!turnKeyId || !turnApiToken) {
      return NextResponse.json({ iceServers: DEFAULT_ICE_SERVERS });
    }

    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${turnKeyId}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${turnApiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 3600 }),
      }
    );

    if (!res.ok) {
      return NextResponse.json({ iceServers: DEFAULT_ICE_SERVERS });
    }

    const data = (await res.json()) as { iceServers?: RTCIceServer[] };
    const cfServers = Array.isArray(data.iceServers) ? data.iceServers : [];

    return NextResponse.json({
      iceServers: [...DEFAULT_ICE_SERVERS, ...cfServers],
    });
  } catch (err) {
    return handleApiError(err);
  }
}
