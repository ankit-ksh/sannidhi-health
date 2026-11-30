import { openMic } from './mics';
import { downsample, encodeWav } from './wav';

/**
 * The always-on microphone for a web call, with its own voice activity detection.
 *
 * It hears when the member starts talking (also while Sannidhi is speaking: that is an
 * interruption), waits through the natural pauses of an elderly speaker, and hands over
 * each finished answer as a 16 kHz WAV. The browser's echo cancellation keeps Sannidhi's
 * own voice out; while she speaks, the bar for "the member is talking" is set higher still.
 * Every answer is also kept for the speech analysis when the call ends.
 */
const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('sannidhi-tap', Tap);
`;

/**
 * off: hear nothing (muted, or waiting for Sannidhi's reply).
 * listen: the member's turn.
 * interrupt: Sannidhi is speaking; only clear, sustained speech counts.
 */
export type MicMode = 'off' | 'listen' | 'interrupt';

const WINDOW_MS = 20; // one detection step
const PRE_ROLL_MS = 400; // kept from before speech is detected, so first syllables survive
const MAX_ANSWER_MS = 28_000; // speech-to-text takes up to 30 s per request
const MIN_VOICED_MS = 250; // shorter bursts are coughs, clicks or noise

interface Tuning {
  /** RMS below this is never speech. */
  floor: number;
  /** How far above the room's noise speech must be. */
  ratio: number;
  /** Voiced time needed to decide that the member is talking. */
  startMs: number;
}

const TUNING: Record<Exclude<MicMode, 'off'>, Tuning> = {
  listen: { floor: 0.012, ratio: 3, startMs: 180 },
  interrupt: { floor: 0.03, ratio: 5, startMs: 350 },
};

export interface MicHandlers {
  /** The member started talking. */
  onSpeechStart?: () => void;
  /** One finished answer. */
  onAnswer?: (wav: Blob, seconds: number) => void;
  /** It was only a cough or a click after all: no answer is coming. */
  onFalseStart?: () => void;
  /** Live loudness, 0..1, about every 80 ms while not off. */
  onLevel?: (level: number) => void;
}

export class AnswerRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private tap: AudioWorkletNode | null = null;
  private rate = 48000;
  readonly segments: Blob[] = [];
  handlers: MicHandlers = {};
  /** Pause after speech that ends an answer. Elders pause mid-thought, so not too short. */
  endOfAnswerMs = 1400;
  /** While Sannidhi uses the device's own voice, echo cancellation helps less: be stricter. */
  strict = false;

  private mode: MicMode = 'off';
  private noise = 0.006; // the room's noise level, learnt while nobody talks
  private pending = new Float32Array(0); // samples not yet in a full window
  private preRoll: Float32Array[] = [];
  private talking = false;
  private voicedMs = 0; // evidence for speech, rises and decays
  private answer: Float32Array[] = [];
  private answerMs = 0;
  private answerVoicedMs = 0;
  private quietMs = 0;
  private lastLevelAt = 0;

  static supported() {
    return (
      typeof window !== 'undefined' &&
      typeof AudioWorkletNode !== 'undefined' &&
      !!navigator.mediaDevices?.getUserMedia
    );
  }

  /** Open the chosen mic ('' = the system default). */
  async open(micId = '') {
    this.stream = await openMic(micId);
    this.ctx = new AudioContext();
    this.rate = this.ctx.sampleRate;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    this.tap = new AudioWorkletNode(this.ctx, 'sannidhi-tap');
    this.tap.port.onmessage = (e: MessageEvent<Float32Array>) => this.feed(e.data);
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.source.connect(this.tap);
  }

  /** Change microphones mid-call, without dropping the call. */
  async switchTo(micId: string) {
    if (!this.ctx || !this.tap) return;
    const stream = await openMic(micId);
    this.source?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = stream;
    this.source = this.ctx.createMediaStreamSource(stream);
    this.source.connect(this.tap);
    this.noise = 0.006; // a new mic, a new room level to learn
    this.reset();
  }

  /** What to listen for now. Leaving a mode drops any half-heard answer, except that
   * an interruption carries on into the member's turn. */
  setMode(mode: MicMode) {
    if (mode === this.mode) return;
    const carryOn = this.mode === 'interrupt' && mode === 'listen' && this.talking;
    this.mode = mode;
    void this.ctx?.resume();
    if (!carryOn) this.reset();
    if (mode === 'off') this.handlers.onLevel?.(0);
  }

  get isTalking() {
    return this.talking;
  }

  private reset() {
    this.talking = false;
    this.voicedMs = 0;
    this.answer = [];
    this.answerMs = 0;
    this.answerVoicedMs = 0;
    this.quietMs = 0;
  }

  private feed(chunk: Float32Array) {
    const size = Math.round((this.rate * WINDOW_MS) / 1000);
    const all = new Float32Array(this.pending.length + chunk.length);
    all.set(this.pending);
    all.set(chunk, this.pending.length);
    let at = 0;
    for (; at + size <= all.length; at += size) this.step(all.slice(at, at + size));
    this.pending = all.slice(at);
  }

  /** One 20 ms window. */
  private step(win: Float32Array) {
    let sum = 0;
    for (let i = 0; i < win.length; i++) sum += win[i] * win[i];
    const rms = Math.sqrt(sum / win.length);

    this.preRoll.push(win);
    if (this.preRoll.length > PRE_ROLL_MS / WINDOW_MS) this.preRoll.shift();
    if (this.mode === 'off') return;

    const now = performance.now();
    if (this.handlers.onLevel && now - this.lastLevelAt > 80) {
      this.lastLevelAt = now;
      // RMS of normal speech sits around 0.02-0.2; spread that over 0..1.
      this.handlers.onLevel(Math.min(1, rms * 6));
    }

    const tune = TUNING[this.mode];
    const floor = this.strict && this.mode === 'interrupt' ? tune.floor * 1.8 : tune.floor;
    const threshold = Math.max(floor, this.noise * tune.ratio);
    // Once talking, softer sounds still count (the end of a word, a quiet voice).
    const voiced = rms > (this.talking ? threshold * 0.6 : threshold);

    if (!this.talking) {
      // Learn the room only from quiet windows, slowly.
      if (!voiced) this.noise = this.noise * 0.97 + Math.min(rms, 0.05) * 0.03;
      this.voicedMs = voiced ? this.voicedMs + WINDOW_MS : Math.max(0, this.voicedMs - WINDOW_MS);
      if (this.voicedMs >= tune.startMs) {
        this.talking = true;
        this.answer = [...this.preRoll];
        this.answerMs = this.preRoll.length * WINDOW_MS;
        this.answerVoicedMs = this.voicedMs;
        this.quietMs = 0;
        this.handlers.onSpeechStart?.();
      }
      return;
    }

    this.answer.push(win);
    this.answerMs += WINDOW_MS;
    if (voiced) {
      this.answerVoicedMs += WINDOW_MS;
      this.quietMs = 0;
    } else {
      this.quietMs += WINDOW_MS;
    }
    // An interruption is only finished once it is the member's turn (setMode('listen')).
    if (this.mode !== 'listen') return;
    if (this.quietMs >= this.endOfAnswerMs || this.answerMs >= MAX_ANSWER_MS) this.finish();
  }

  /** The member pressed Send: the answer ends here, even if noise keeps it "talking". */
  finishNow() {
    if (this.mode === 'listen' && this.talking) this.finish();
  }

  private finish() {
    // Keep a little of the trailing quiet, drop the rest.
    const keep = this.answer.length - Math.max(0, (this.quietMs - 300) / WINDOW_MS);
    const parts = this.answer.slice(0, Math.max(0, Math.round(keep)));
    const voicedMs = this.answerVoicedMs;
    this.reset();
    if (voicedMs < MIN_VOICED_MS || !parts.length) {
      this.handlers.onFalseStart?.();
      return;
    }
    const length = parts.reduce((n, p) => n + p.length, 0);
    const samples = new Float32Array(length);
    let offset = 0;
    for (const p of parts) {
      samples.set(p, offset);
      offset += p.length;
    }
    const wav = encodeWav(downsample(samples, this.rate));
    this.segments.push(wav);
    this.handlers.onAnswer?.(wav, length / this.rate);
  }

  close() {
    this.mode = 'off';
    this.reset();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = null;
    this.stream = null;
    this.source = null;
    this.tap = null;
  }
}
