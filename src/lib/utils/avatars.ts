export const ACCENT_SWATCHES = [
  { name: "Sky Cyan", hex: "#38BDF8" },
  { name: "Wisteria Violet", hex: "#A78BFA" },
  { name: "Sunset Amber", hex: "#F59E0B" },
  { name: "Crimson Torii", hex: "#F43F5E" },
  { name: "Mint Breeze", hex: "#34D399" },
  { name: "Sakura Rose", hex: "#FB7185" },
  { name: "Indigo Dusk", hex: "#818CF8" },
  { name: "Gold Horizon", hex: "#FBBF24" },
] as const;

export const EMOJI_PRESETS = [
  "🌌",
  "☁️",
  "✨",
  "🦊",
  "🕊️",
  "🌙",
  "⚡",
  "🎐",
  "🪁",
  "🌸",
  "🛸",
  "🎧",
] as const;

export interface CrestDefinition {
  id: string;
  label: string;
  paths: string[];
}

export const CREST_DESIGNS: CrestDefinition[] = [
  {
    id: "crest-1",
    label: "Sora Horizon",
    paths: [
      "M12 4L20 12L12 20L4 12Z",
      "M12 8L16 12L12 16L8 12Z",
    ],
  },
  {
    id: "crest-2",
    label: "Kaze Wing",
    paths: [
      "M4 15C8 8 15 6 20 5C17 11 14 15 8 19Z",
      "M7 14C10 11 13 10 17 9",
    ],
  },
  {
    id: "crest-3",
    label: "Hoshi Star",
    paths: [
      "M12 3L14.5 9.5L21 12L14.5 14.5L12 21L9.5 14.5L3 12L9.5 9.5Z",
    ],
  },
  {
    id: "crest-4",
    label: "Tsuki Crescent",
    paths: [
      "M16 5A8 8 0 1 0 16 19A6 6 0 1 1 16 5Z",
    ],
  },
  {
    id: "crest-5",
    label: "Torii Gate",
    paths: [
      "M4 7H20M6 10H18M8 7V19M16 7V19",
    ],
  },
  {
    id: "crest-6",
    label: "Kumo Cloud",
    paths: [
      "M7 17H17A4 4 0 0 0 17.5 9.1A5 5 0 0 0 8 8.5A3.5 3.5 0 0 0 7 17Z",
    ],
  },
  {
    id: "crest-7",
    label: "Aoi Prism",
    paths: [
      "M12 3L20 18H4Z",
      "M12 9L15.5 16H8.5Z",
    ],
  },
  {
    id: "crest-8",
    label: "Nagi Wave",
    paths: [
      "M3 12C6 8 9 16 12 12C15 8 18 16 21 12",
      "M3 16C6 12 9 20 12 16C15 12 18 20 21 16",
    ],
  },
  {
    id: "crest-9",
    label: "Hikari Orbit",
    paths: [
      "M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
      "M4 12a8 4 30 1 0 16 0a8 4 30 1 0 -16 0",
    ],
  },
  {
    id: "crest-10",
    label: "Fūin Seal",
    paths: [
      "M12 3L19 7V17L12 21L5 17V7Z",
      "M12 7V17M8 10L16 14M16 10L8 14",
    ],
  },
  {
    id: "crest-11",
    label: "Tori Origami",
    paths: [
      "M3 13L11 5L14 11L21 9L13 18L10 13Z",
    ],
  },
  {
    id: "crest-12",
    label: "Yume Compass",
    paths: [
      "M12 3V21M3 12H21",
      "M7 7L17 17M17 7L7 17",
    ],
  },
];

export function resizeAvatarToWebP(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const size = 160;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL("image/webp", 0.82);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not load avatar image"));
    };
    img.src = objectUrl;
  });
}
