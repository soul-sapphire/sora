const PREFIXES = ["SORA", "KAZE", "KUMO", "HOSHI", "TSUKI", "AOI", "YUME"];
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // Excludes confusing 0/O, 1/I

export function generateRoomCode(): string {
  const prefix = PREFIXES[Math.floor(Math.random() * PREFIXES.length)] ?? "SORA";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += ALPHABET[Math.floor(Math.random() * ALPHABET.length)] ?? "X";
  }
  return `${prefix}-${suffix}`;
}

export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}

const ALIAS_WORDS = [
  "Kaze",
  "Sora",
  "Hoshi",
  "Kumo",
  "Aoi",
  "Yume",
  "Nagi",
  "Haru",
  "Mizu",
  "Tori",
];

export function generateDefaultNickname(): string {
  const word = ALIAS_WORDS[Math.floor(Math.random() * ALIAS_WORDS.length)] ?? "Sora";
  const num = Math.floor(10 + Math.random() * 89);
  return `${word}Pilot-${num}`;
}
