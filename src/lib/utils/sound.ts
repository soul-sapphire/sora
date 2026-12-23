"use client";

export type ChimeKind = "upload" | "p2p" | "burn" | "join";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak = 0.06,
  type: OscillatorType = "sine"
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSkyChime(kind: ChimeKind, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (kind === "upload") {
    // Soft major ninth arpeggio (C5 - E5 - G5 - D6)
    playTone(ctx, 523.25, 0, 0.25, 0.05);
    playTone(ctx, 659.25, 0.07, 0.28, 0.045);
    playTone(ctx, 783.99, 0.14, 0.35, 0.04);
  } else if (kind === "p2p") {
    // Crisp dual ping
    playTone(ctx, 880, 0, 0.18, 0.055, "triangle");
    playTone(ctx, 1174.66, 0.1, 0.28, 0.05, "triangle");
  } else if (kind === "burn") {
    // Crystalline descending fade
    playTone(ctx, 1046.5, 0, 0.22, 0.04);
    playTone(ctx, 783.99, 0.08, 0.26, 0.03);
    playTone(ctx, 523.25, 0.16, 0.35, 0.02);
  } else if (kind === "join") {
    playTone(ctx, 587.33, 0, 0.2, 0.035);
    playTone(ctx, 880, 0.08, 0.25, 0.035);
  }
}
