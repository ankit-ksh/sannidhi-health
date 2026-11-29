/**
 * Browser voice calls between two people (WebRTC). Sound goes straight from one browser to
 * the other; our API only carries one offer and one answer. Each side waits until its
 * network candidates are gathered and sends them inside that one description, so no
 * live signalling channel is needed.
 *
 * A public STUN server finds each browser's address. Without a TURN relay some strict
 * mobile networks cannot connect; ordinary Wi-Fi and most broadband can.
 */

const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
const GATHER_MS = 4000;

export const canTalkInApp = () =>
  typeof window !== 'undefined' &&
  typeof window.RTCPeerConnection !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia;

export type PeerState = 'new' | 'connecting' | 'connected' | 'disconnected' | 'failed' | 'closed';

export class Peer {
  private pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  private local: MediaStream | null = null;
  private audio = new Audio();
  /** The microphone was refused: this side can still hear the other person. */
  micBlocked = false;
  onState?: (state: PeerState) => void;

  constructor() {
    this.audio.autoplay = true;
    this.pc.ontrack = (e) => {
      this.audio.srcObject = e.streams[0] ?? new MediaStream([e.track]);
      void this.audio.play().catch(() => {});
    };
    this.pc.onconnectionstatechange = () => this.onState?.(this.pc.connectionState);
  }

  /** Caller: a description to send to the person being called. */
  async offer(): Promise<string> {
    await this.openMic();
    await this.pc.setLocalDescription(await this.pc.createOffer());
    return this.described();
  }

  /** The person called: answer the caller's description. */
  async answer(offer: string): Promise<string> {
    await this.pc.setRemoteDescription(JSON.parse(offer) as RTCSessionDescriptionInit);
    await this.openMic();
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    return this.described();
  }

  /** Caller: the other side picked up. */
  async accept(answer: string) {
    await this.pc.setRemoteDescription(JSON.parse(answer) as RTCSessionDescriptionInit);
  }

  setMuted(muted: boolean) {
    this.local?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  }

  setVolume(volume: number) {
    this.audio.volume = volume;
  }

  close() {
    this.local?.getTracks().forEach((t) => t.stop());
    this.pc.close();
    this.audio.srcObject = null;
  }

  private async openMic() {
    try {
      this.local = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.local.getTracks().forEach((t) => this.pc.addTrack(t, this.local!));
    } catch {
      this.micBlocked = true;
      // Still take part: receive the other person's voice.
      if (!this.pc.getTransceivers().length)
        this.pc.addTransceiver('audio', { direction: 'recvonly' });
    }
  }

  /** Our description once candidates are gathered (or after a few seconds, whichever first). */
  private async described(): Promise<string> {
    if (this.pc.iceGatheringState !== 'complete') {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, GATHER_MS);
        this.pc.addEventListener('icegatheringstatechange', () => {
          if (this.pc.iceGatheringState === 'complete') {
            clearTimeout(timer);
            resolve();
          }
        });
      });
    }
    return JSON.stringify(this.pc.localDescription);
  }
}

// ---------- call music ----------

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
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
