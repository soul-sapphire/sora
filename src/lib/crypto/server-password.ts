import { randomBytes, scrypt, timingSafeEqual, createHash } from "crypto";

function scryptAsync(
  password: string,
  salt: string,
  keylen = 64
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashAuthKey(authKey: string): Promise<string> {
  const serverSalt = randomBytes(16).toString("hex");
  const derived = await scryptAsync(authKey, serverSalt, 64);
  return `${serverSalt}:${derived.toString("hex")}`;
}

export async function verifyAuthKey(
  authKey: string,
  storedVerifier: string
): Promise<boolean> {
  const parts = storedVerifier.split(":");
  if (parts.length !== 2) return false;
  const [serverSalt, expectedHex] = parts;
  if (!serverSalt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = await scryptAsync(authKey, serverSalt, expectedBuf.length);
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function hashPairingToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyBearerSecret(
  provided: string | null,
  expected: string
): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
