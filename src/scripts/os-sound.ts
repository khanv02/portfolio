import { safeStorageGet } from './storage';

let audioCtx: AudioContext | null = null;

function isMuted(): boolean {
  return typeof window === 'undefined' || safeStorageGet('os-muted') === 'true';
}

function getContext(): AudioContext | null {
  if (isMuted()) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freqStart: number, freqEnd: number, durationSec: number, gainPeak: number, type: OscillatorType = 'triangle'): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.01);
}

/** Soft tactile UI click */
export function playClickSound(): void {
  playTone(540, 310, 0.035, 0.028, 'triangle');
}

/** Crisp CRT power toggle chirp */
export function playCrtToggleSound(turningOff: boolean): void {
  if (turningOff) {
    playTone(420, 95, 0.14, 0.03, 'sine');
  } else {
    playTone(140, 620, 0.16, 0.03, 'sine');
  }
}

/** Boot / enter confirmation chime */
export function playBootChime(): void {
  playTone(660, 880, 0.09, 0.03, 'triangle');
}
