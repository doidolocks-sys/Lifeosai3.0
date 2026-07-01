"use client";

import { useSoundStore } from "@/store/sound";

/**
 * Cyber sound effects — synthesized via Web Audio API (no audio files needed).
 *
 * Each effect is a short envelope-shaped oscillator burst with cyberpunk
 * character: square/sawtooth waves, sharp attack, quick exponential decay.
 *
 * Usage:
 *   import { playSound } from "@/lib/sounds";
 *   playSound("click");
 *
 * Effects auto-respect the user's `useSoundStore.enabled` preference. If
 * sounds are disabled (default), the function is a no-op.
 *
 * The AudioContext is created lazily on first play (after a user gesture,
 * satisfying browser autoplay policies).
 */

type EffectName =
  | "click"
  | "hover"
  | "success"
  | "error"
  | "open"
  | "close"
  | "capture"
  | "panic"
  | "navigate"
  | "toggle";

let _ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (_ctx) return _ctx;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    _ctx = new Ctor();
    return _ctx;
  } catch {
    return null;
  }
}

interface EffectSpec {
  freq: number;
  freqEnd?: number;
  type: OscillatorType;
  duration: number; // seconds
  attack?: number; // seconds
  gain?: number; // 0..1 peak
  detune?: number; // cents
}

const EFFECTS: Record<EffectName, EffectSpec | EffectSpec[]> = {
  // Short tick — for hover micro-feedback
  hover: {
    freq: 2400,
    type: "sine",
    duration: 0.04,
    attack: 0.001,
    gain: 0.04,
  },
  // Slightly louder tick — for clicks
  click: {
    freq: 1800,
    type: "square",
    duration: 0.06,
    attack: 0.001,
    gain: 0.08,
  },
  // Two-tone rising — for opens
  open: [
    { freq: 440, type: "sine", duration: 0.08, gain: 0.1 },
    { freq: 880, type: "sine", duration: 0.1, gain: 0.08 },
  ],
  // Two-tone falling — for closes
  close: [
    { freq: 880, type: "sine", duration: 0.07, gain: 0.08 },
    { freq: 440, type: "sine", duration: 0.09, gain: 0.07 },
  ],
  // Rising sweep — for successful actions (capture, save, etc.)
  success: {
    freq: 600,
    freqEnd: 1400,
    type: "sawtooth",
    duration: 0.18,
    attack: 0.005,
    gain: 0.09,
  },
  // Descending buzz — for errors
  error: {
    freq: 320,
    freqEnd: 110,
    type: "sawtooth",
    duration: 0.32,
    attack: 0.005,
    gain: 0.11,
  },
  // Bright chime — for AI capture completion
  capture: [
    { freq: 1200, type: "sine", duration: 0.08, gain: 0.08 },
    { freq: 1800, type: "sine", duration: 0.1, gain: 0.07 },
    { freq: 2400, type: "sine", duration: 0.12, gain: 0.06 },
  ],
  // Alarm pulse — for panic button
  panic: {
    freq: 200,
    freqEnd: 800,
    type: "square",
    duration: 0.5,
    attack: 0.01,
    gain: 0.12,
  },
  // Soft whoosh — for module navigation
  navigate: {
    freq: 200,
    freqEnd: 900,
    type: "triangle",
    duration: 0.15,
    attack: 0.005,
    gain: 0.07,
  },
  // Soft blip — for toggles
  toggle: {
    freq: 720,
    type: "sine",
    duration: 0.07,
    attack: 0.002,
    gain: 0.08,
  },
};

function playSpec(ctx: AudioContext, spec: EffectSpec, volume: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = spec.type;
  osc.frequency.setValueAtTime(spec.freq, ctx.currentTime);
  if (spec.freqEnd) {
    osc.frequency.exponentialRampToValueAtTime(
      spec.freqEnd,
      ctx.currentTime + spec.duration
    );
  }
  if (spec.detune) osc.detune.setValueAtTime(spec.detune, ctx.currentTime);

  const peak = (spec.gain ?? 0.08) * volume;
  const attack = spec.attack ?? 0.005;
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(peak, ctx.currentTime + attack);
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    ctx.currentTime + spec.duration
  );

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + spec.duration + 0.02);
}

function playEffect(name: EffectName, volumeOverride?: number) {
  // Check user preference (skip if disabled)
  if (!useSoundStore.getState().enabled) return;
  const volume = volumeOverride ?? useSoundStore.getState().volume;
  if (volume <= 0) return;

  const ctx = getCtx();
  if (!ctx) return;
  // Resume if suspended (autoplay policy)
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const spec = EFFECTS[name];
  if (Array.isArray(spec)) {
    spec.forEach((s, i) => {
      setTimeout(() => playSpec(ctx, s, volume), i * 60);
    });
  } else {
    playSpec(ctx, spec, volume);
  }
}

// Public API
export const playSound = {
  click: () => playEffect("click"),
  hover: () => playEffect("hover"),
  success: () => playEffect("success"),
  error: () => playEffect("error"),
  open: () => playEffect("open"),
  close: () => playEffect("close"),
  capture: () => playEffect("capture"),
  panic: () => playEffect("panic"),
  navigate: () => playEffect("navigate"),
  toggle: () => playEffect("toggle"),
};

/**
 * SoundToggle — header button that toggles the sound preference.
 * Shows the current state with an icon (Volume2 / VolumeX).
 * Includes a small "test" beep on enable so user can hear what it sounds like.
 */
export function SoundToggle() {
  const enabled = useSoundStore((s) => s.enabled);
  const toggle = useSoundStore((s) => s.toggle);

  function handleToggle() {
    const newEnabled = !enabled;
    toggle();
    if (newEnabled) {
      // Play a small confirmation chirp so the user hears what it sounds like
      setTimeout(() => playEffect("capture", 0.25), 50);
    }
  }

  return (
    <button
      onClick={handleToggle}
      aria-label={enabled ? "Desativar sons" : "Ativar sons cyberpunk"}
      className={`group relative grid h-9 w-9 place-items-center rounded-lg border transition-all ${
        enabled
          ? "border-[#2bff88]/50 bg-[#2bff88]/12 text-[#2bff88]"
          : "border-[#b14dff]/30 bg-[#b14dff]/5 text-muted-foreground hover:bg-[#b14dff]/15"
      }`}
      title={enabled ? "Sons ATIVADOS" : "Sons desativados"}
    >
      {/* icon */}
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {enabled ? (
          <>
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </>
        ) : (
          <>
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <line x1="23" y1="9" x2="17" y2="15" />
            <line x1="17" y1="9" x2="23" y2="15" />
          </>
        )}
      </svg>
      {/* corner indicator */}
      <span
        className={`pointer-events-none absolute -right-px -top-px h-1.5 w-1.5 border-r border-t ${
          enabled ? "border-[#2bff88]" : "border-[#b14dff]/40"
        }`}
      />
      {/* pulse when enabled */}
      {enabled && (
        <span className="pointer-events-none absolute inset-0 rounded-lg animate-pulse-glow opacity-50" />
      )}
    </button>
  );
}
