import { getItem, setItem } from '@/lib/storage';

/**
 * Sannidhi's sounds, all in one classical voice on the same Sa: the caller tune (Raag
 * Bhupali), the ringtone (Raag Yaman), and short cues for moments that deserve one -
 * a call connecting or ending, a message or alert arriving, a check-in saved. Everything
 * is made with Web Audio, so there are no audio files, and everything is quiet.
 * People can turn sounds off in Settings.
 */

const KEY = 'sannidhi.sounds';

/** Browsers can play these; Expo Go phones cannot (see sound.native.ts). */
export const canPlaySounds = true;

export function soundsOn() {
  return getItem(KEY) !== 'off';
}

export function setSoundsOn(on: boolean) {
  setItem(KEY, on ? null : 'off');
}

function audioContext(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ??
    null
  );
}

const SA = 261.63; // C4, the tonic both tunes are built on
const note = (semitones: number) => SA * 2 ** (semitones / 12);

type Voice = (freq: number, at: number, length: number, level: number) => void;

/**
 * Plays `phrase` over and over until stopped, fading in and out so it never clicks.
 * `phrase` schedules one pass from a start time and returns how long that pass lasts.
 */
function loop(
  volume: number,
  fadeIn: number,
  phrase: (ctx: AudioContext, out: GainNode, from: number) => number,
): () => void {
  const Ctx = soundsOn() ? audioContext() : null;
  if (!Ctx) return () => {};
  const ctx = new Ctx();
  const out = ctx.createGain();
  out.gain.setValueAtTime(0, ctx.currentTime);
  out.gain.linearRampToValueAtTime(volume, ctx.currentTime + fadeIn);
  out.connect(ctx.destination);

  let next = ctx.currentTime + 0.1;
  next += phrase(ctx, out, next);
  // Schedule each pass a little before the last one ends, so there is no gap.
  const timer = setInterval(() => {
    if (ctx.currentTime > next - 1.5) next += phrase(ctx, out, next);
  }, 500);

  return () => {
    clearInterval(timer);
    const now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(0, now + 0.3);
    setTimeout(() => void ctx.close(), 400);
  };
}

/** A soft held tone (flute-like), for the drone and the caller tune. */
function soft(ctx: AudioContext, out: GainNode, type: OscillatorType = 'triangle'): Voice {
  return (freq, at, length, level) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
  };
}

/** A plucked string (sitar-like): bright at the start, mellowing as it decays. */
function plucked(ctx: AudioContext, out: GainNode): Voice {
  return (freq, at, length, level) => {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.Q.value = 4;
    filter.frequency.setValueAtTime(freq * 8, at);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.5, at + length);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(filter).connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
  };
}

/**
 * The ringtone when someone calls you: a bright, plucked phrase in Raag Yaman (Ni Re Ga
 * Ma# Pa, the evening raag), quicker than the caller tune so it catches the ear, with a
 * short pause between passes like a phone's ring.
 */
export function ring(): () => void {
  // [semitones above Sa, beats]; 11 = Ni below Sa' (Ni Re Ga use -1, 2, 4), 6 = tivra Ma.
  const PHRASE: [number, number][] = [
    [-1, 0.5],
    [2, 0.5],
    [4, 1],
    [6, 0.5],
    [7, 0.5],
    [9, 1],
    [11, 0.5],
    [12, 1.5],
    [11, 0.5],
    [9, 0.5],
    [7, 1],
    [4, 2],
  ];
  const BEAT = 0.26;
  const REST = 1.2;
  return loop(0.55, 0.3, (ctx, out, from) => {
    const pluck = plucked(ctx, out);
    const hum = soft(ctx, out, 'sine');
    let at = from;
    for (const [step, beats] of PHRASE) {
      pluck(note(step), at, Math.max(0.6, beats * BEAT * 2.5), 0.11);
      at += beats * BEAT;
    }
    hum(SA / 2, from, at - from + 0.6, 0.04); // a low Sa under the phrase
    return at - from + REST;
  });
}

/**
 * Soft music for the caller while the other phone rings, like an Indian caller tune: a
 * slow Bhupali-style phrase (Sa Re Ga Pa Dha) over a quiet Sa-Pa drone, looped until
 * stopped. Generated here, so there is no audio file to ship.
 */
export function callerTune(): () => void {
  // Sa Re Ga Pa Dha Sa' with gentle steps back; [semitones above Sa, beats].
  const PHRASE: [number, number][] = [
    [0, 1],
    [2, 1],
    [4, 2],
    [7, 1],
    [9, 1],
    [7, 2],
    [4, 1],
    [7, 1],
    [9, 1],
    [12, 3],
    [9, 1],
    [7, 1],
    [4, 2],
    [2, 1],
    [4, 1],
    [0, 4],
  ];
  const BEAT = 0.42;
  const LENGTH = PHRASE.reduce((n, [, beats]) => n + beats, 0) * BEAT;
  return loop(0.5, 1.2, (ctx, out, from) => {
    const flute = soft(ctx, out);
    const drone = soft(ctx, out, 'sine');
    // The drone: Sa and Pa an octave down, breathing slowly under the melody.
    drone(SA / 2, from, LENGTH, 0.05);
    drone(note(7) / 2, from + LENGTH / 2, LENGTH / 2, 0.035);
    let at = from;
    for (const [step, beats] of PHRASE) {
      const length = beats * BEAT * 1.6; // let each note ring into the next
      flute(note(step), at, length, 0.09);
      drone(note(step) * 2, at, length * 0.6, 0.015); // a little shimmer
      at += beats * BEAT;
    }
    return LENGTH;
  });
}

/** A temple-bell tone: a pure note with a quieter, fast-fading overtone. */
function bell(ctx: AudioContext, out: GainNode): Voice {
  const tone = soft(ctx, out, 'sine');
  return (freq, at, length, level) => {
    tone(freq, at, length, level);
    tone(freq * 2.76, at, length * 0.35, level * 0.3);
  };
}

// ---------- short cues ----------

export type Cue = 'connected' | 'ended' | 'message' | 'sent' | 'alert' | 'saved';

const VOICES = { pluck: plucked, flute: soft, bell };

/** Each cue: a voice, a beat (s), a level, and [semitones above Sa, beats] notes. */
const CUES: Record<
  Cue,
  { voice: keyof typeof VOICES; beat: number; level: number; notes: [number, number][] }
> = {
  // Sa Pa Sa', rising: you are through.
  connected: {
    voice: 'pluck',
    beat: 0.13,
    level: 0.1,
    notes: [
      [0, 1],
      [7, 1],
      [12, 3],
    ],
  },
  // Pa Ga Re Sa, settling home: the call is over (Bhupali, like the caller tune).
  ended: {
    voice: 'flute',
    beat: 0.2,
    level: 0.08,
    notes: [
      [7, 1],
      [4, 1],
      [2, 1],
      [0, 3],
    ],
  },
  // Ga Pa on a small bell: someone wrote to you.
  message: {
    voice: 'bell',
    beat: 0.15,
    level: 0.09,
    notes: [
      [4, 1],
      [7, 3],
    ],
  },
  // One soft Pa: your message went.
  sent: { voice: 'bell', beat: 0.1, level: 0.04, notes: [[7, 2]] },
  // Ga Ma# Pa Ni (Yaman), plucked: something needs a look, without alarm.
  alert: {
    voice: 'pluck',
    beat: 0.14,
    level: 0.11,
    notes: [
      [4, 1],
      [6, 1],
      [7, 1],
      [11, 4],
    ],
  },
  // Sa Ga Pa Sa': the check-in is done and saved.
  saved: {
    voice: 'flute',
    beat: 0.16,
    level: 0.08,
    notes: [
      [0, 1],
      [4, 1],
      [7, 1],
      [12, 4],
    ],
  },
};

let shared: AudioContext | null = null;

/** Play a short cue (about a second). Does nothing when sounds are off. */
export function cue(name: Cue) {
  const Ctx = soundsOn() ? audioContext() : null;
  if (!Ctx) return;
  try {
    shared ??= new Ctx();
    if (shared.state === 'suspended') void shared.resume();
    const ctx = shared;
    const out = ctx.createGain();
    out.gain.value = 0.6;
    out.connect(ctx.destination);
    const { voice, beat, level, notes } = CUES[name];
    const play = VOICES[voice](ctx, out);
    let at = ctx.currentTime + 0.02;
    for (const [step, beats] of notes) {
      play(note(step), at, Math.max(0.5, beats * beat * 2), level);
      at += beats * beat;
    }
  } catch {
    // Sound is a nicety; never let it break the app.
  }
}
