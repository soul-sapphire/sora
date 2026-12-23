"use client";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

async function derivePbkdf2Bits(
  password: string,
  saltB64: string,
  domainInfo: string,
  iterations = 150_000
): Promise<ArrayBuffer> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const saltBytes = fromBase64Url(saltB64);
  const infoBytes = enc.encode(domainInfo);
  const combinedSalt = new Uint8Array(new ArrayBuffer(saltBytes.length + infoBytes.length));
  combinedSalt.set(saltBytes, 0);
  combinedSalt.set(infoBytes, saltBytes.length);

  return crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: combinedSalt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
}

/**
 * Derives the server authentication key (sent to /api/rooms/join or /api/rooms/create).
 * Uses a distinct salt and domain separator ("sora-auth-v1") from the E2EE key.
 */
export async function deriveAuthKey(
  password: string,
  authSalt: string
): Promise<string> {
  const bits = await derivePbkdf2Bits(password, authSalt, "sora-auth-v1");
  return toBase64Url(new Uint8Array(bits));
}

/**
 * Derives the client-only AES-GCM-256 CryptoKey for Zero-Knowledge E2EE.
 * Uses encSalt and domain separator ("sora-e2ee-v1") — never leaves the browser.
 */
export async function deriveE2EEKey(
  password: string,
  encSalt: string
): Promise<CryptoKey> {
  const bits = await derivePbkdf2Bits(password, encSalt, "sora-e2ee-v1");
  return crypto.subtle.importKey(
    "raw",
    bits,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
}

export async function exportE2EEKeyToSession(
  roomCode: string,
  keyVersion: number,
  key: CryptoKey
): Promise<void> {
  if (typeof window === "undefined") return;
  const raw = await crypto.subtle.exportKey("raw", key);
  const b64 = toBase64Url(new Uint8Array(raw));
  sessionStorage.setItem(`sora-e2ee-${roomCode}-v${keyVersion}`, b64);
}

export async function importE2EEKeyFromSession(
  roomCode: string,
  keyVersion: number
): Promise<CryptoKey | null> {
  if (typeof window === "undefined") return null;
  const b64 = sessionStorage.getItem(`sora-e2ee-${roomCode}-v${keyVersion}`);
  if (!b64) return null;
  try {
    const raw = fromBase64Url(b64);
    return await crypto.subtle.importKey(
      "raw",
      raw,
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"]
    );
  } catch {
    return null;
  }
}

export function clearE2EEKeyFromSession(roomCode: string): void {
  if (typeof window === "undefined") return;
  for (let i = sessionStorage.length - 1; i >= 0; i--) {
    const k = sessionStorage.key(i);
    if (k && k.startsWith(`sora-e2ee-${roomCode}-`)) {
      sessionStorage.removeItem(k);
    }
  }
}
