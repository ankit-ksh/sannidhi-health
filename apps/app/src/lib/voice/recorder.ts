import { downsample, encodeWav } from './wav';

/**
 * Records the member's answers only (never Sannidhi's voice), one WAV per answer.
 * Web only: uses an AudioWorklet loaded from an inline module.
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

const MIN_ANSWER_S = 0.6;

export class AnswerRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private chunks: Float32Array[] = [];
  private recording = false;
  readonly segments: Blob[] = [];

  static supported() {
    return (
      typeof window !== 'undefined' &&
      typeof AudioWorkletNode !== 'undefined' &&
      !!navigator.mediaDevices?.getUserMedia
    );
  }

  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      // Keep the voice natural for the measurements; echo cancellation stops Sannidhi's voice.
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
    });
    this.ctx = new AudioContext();
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const source = this.ctx.createMediaStreamSource(this.stream);
    const tap = new AudioWorkletNode(this.ctx, 'sannidhi-tap');
    tap.port.onmessage = (e: MessageEvent<Float32Array>) => {
      if (this.recording) this.chunks.push(e.data);
    };
    source.connect(tap);
  }

  start() {
    this.chunks = [];
    this.recording = true;
    void this.ctx?.resume();
  }

  /** Ends the current answer and keeps it if it is long enough to measure. */
  stop() {
    this.recording = false;
    if (!this.ctx || !this.chunks.length) return;
    const length = this.chunks.reduce((n, c) => n + c.length, 0);
    if (length >= this.ctx.sampleRate * MIN_ANSWER_S) {
      const all = new Float32Array(length);
      let offset = 0;
      for (const c of this.chunks) {
        all.set(c, offset);
        offset += c.length;
      }
      this.segments.push(encodeWav(downsample(all, this.ctx.sampleRate)));
    }
    this.chunks = [];
  }

  close() {
    this.recording = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = null;
    this.stream = null;
  }
}
