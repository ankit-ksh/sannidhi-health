/**
 * Browser voice calls between two people (WebRTC). Sound goes straight from one browser to
 * the other; our API only carries one offer and one answer. Each side waits until its
 * network candidates are gathered and sends them inside that one description, so no
 * live signalling channel is needed.
 *
 * A public STUN server finds each browser's address. Without a TURN relay some strict
 * mobile networks cannot connect; ordinary Wi-Fi and most broadband can.
 */

import { openMic, routeAudio, savedMic } from '@/lib/voice/mics';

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
  private meter: { ctx: AudioContext; analyser: AnalyserNode; data: Float32Array } | null = null;
  /** The microphone was refused: this side can still hear the other person. */
  micBlocked = false;
  onState?: (state: PeerState) => void;

  constructor() {
    this.audio.autoplay = true;
    void routeAudio(this.audio);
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

  /** Hear the other person on another speaker, mid-call. */
  setSpeaker(id: string) {
    void routeAudio(this.audio, id);
  }

  /** Talk through another microphone, mid-call: the new track replaces the old one. */
  async setMic(id: string) {
    const next = await openMic(id);
    const track = next.getAudioTracks()[0];
    const sender = this.pc.getSenders().find((s) => s.track?.kind === 'audio');
    if (!track || !sender) {
      next.getTracks().forEach((t) => t.stop());
      return;
    }
    track.enabled = this.local?.getAudioTracks()[0]?.enabled ?? true; // keep mute as it was
    await sender.replaceTrack(track);
    this.local?.getTracks().forEach((t) => t.stop());
    this.local = next;
    this.listen(next);
  }

  /** How loud this side's voice is right now, 0..1 (for the mic meter). */
  level(): number {
    if (!this.meter) return 0;
    const { analyser, data } = this.meter;
    analyser.getFloatTimeDomainData(data as Float32Array<ArrayBuffer>);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    return Math.min(1, Math.sqrt(sum / data.length) * 6);
  }

  close() {
    this.local?.getTracks().forEach((t) => t.stop());
    this.pc.close();
    this.audio.srcObject = null;
    void this.meter?.ctx.close().catch(() => {});
    this.meter = null;
  }

  private listen(stream: MediaStream) {
    try {
      void this.meter?.ctx.close().catch(() => {});
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      this.meter = { ctx, analyser, data: new Float32Array(analyser.fftSize) };
    } catch {
      this.meter = null; // no meter is fine
    }
  }

  private async openMic() {
    try {
      this.local = await openMic(savedMic());
      this.local.getTracks().forEach((t) => this.pc.addTrack(t, this.local!));
      this.listen(this.local);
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
