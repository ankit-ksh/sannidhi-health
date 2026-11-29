import { api, type TalkCall } from '@/lib/api';
import { saveMic, saveSpeaker } from '@/lib/voice/mics';
import { setLoudspeaker } from '@/lib/voice/route';

import { Peer, type PeerState } from './peer';

export type TalkPhase = 'dialing' | 'ringing' | 'connecting' | 'live' | 'ended';
export type TalkEnd = 'declined' | 'missed' | 'ended' | 'failed';

export interface TalkState {
  phase: TalkPhase;
  ended: TalkEnd | null;
  other: { id: string; name: string };
  /** This side placed the call (so it can call again if nobody answers). */
  outgoing: boolean;
  muted: boolean;
  speaker: boolean;
  /** When both sides were connected (ms), for the call timer. */
  connectedAt: number | null;
  /** This side's microphone was refused: they can hear, not speak. */
  micBlocked: boolean;
  /** How loud this side's voice is, 0..1, for the mic meter. */
  level: number;
}

const POLL_MS = 1500;

/**
 * One call between two people, outside React: the caller's side (`place`) or the person
 * being called (`pickUp`). It polls the API for the other side's answer or hang-up, and
 * the browsers talk to each other directly. Subscribe for state; the UI only renders it.
 */
export class TalkSession {
  private state: TalkState;
  private listeners = new Set<() => void>();
  private peer = new Peer();
  private id: number | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;
  private levels: ReturnType<typeof setInterval> | null = setInterval(() => {
    const level = this.state.muted ? 0 : this.peer.level();
    if (Math.abs(level - this.state.level) > 0.02) this.set({ level });
  }, 100);
  private closed = false;

  private constructor(other: { id: string; name: string }, phase: TalkPhase) {
    this.state = {
      phase,
      ended: null,
      other,
      outgoing: phase === 'dialing',
      muted: false,
      speaker: true,
      connectedAt: null,
      micBlocked: false,
      level: 0,
    };
    this.peer.onState = (s) => this.onPeer(s);
  }

  /** Call someone in the app. */
  static place(to: { id: string; name: string }, onEnd?: () => void) {
    const s = new TalkSession(to, 'dialing');
    s.onEnd = onEnd;
    void s.dial(to.id);
    return s;
  }

  /** Answer someone who is ringing. */
  static pickUp(call: TalkCall, onEnd?: () => void) {
    const s = new TalkSession({ id: call.caller_id, name: call.caller_name }, 'connecting');
    s.onEnd = onEnd;
    void s.answer(call);
    return s;
  }

  onEnd?: () => void;

  // ---------- store ----------

  getState = () => this.state;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(patch: Partial<TalkState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  // ---------- controls ----------

  toggleMute = () => {
    const muted = !this.state.muted;
    this.peer.setMuted(muted);
    this.set({ muted });
  };

  toggleSpeaker = () => {
    const speaker = !this.state.speaker;
    void setLoudspeaker(speaker);
    this.set({ speaker });
  };

  /** Use another microphone from now on (and on the next call). */
  setMic = async (id: string) => {
    saveMic(id);
    await this.peer.setMic(id).catch(() => {
      /* that mic could not be opened: keep the one in use */
    });
  };

  /** Hear the call on another speaker (kept for next time). */
  setSpeaker = (id: string) => {
    saveSpeaker(id);
    this.peer.setSpeaker(id);
  };

  hangUp = () => {
    if (this.id != null && !this.closed) {
      void api(`/api/talk/calls/${this.id}/end`, { method: 'POST' }).catch(() => {});
    }
    this.finish(this.state.phase === 'live' ? 'ended' : 'missed');
  };

  // ---------- flow ----------

  private async dial(to: string) {
    try {
      const offer = await this.peer.offer();
      this.set({ micBlocked: this.peer.micBlocked });
      if (this.closed) return;
      const call = await api<TalkCall>('/api/talk/calls', {
        method: 'POST',
        body: JSON.stringify({ to, offer }),
      });
      this.id = call.id;
      if (this.closed) return this.hangUp();
      this.set({ phase: 'ringing' });
      this.watch();
    } catch {
      this.finish('failed');
    }
  }

  private async answer(call: TalkCall) {
    this.id = call.id;
    try {
      const answer = await this.peer.answer(call.offer ?? '');
      this.set({ micBlocked: this.peer.micBlocked });
      await api(`/api/talk/calls/${call.id}/answer`, {
        method: 'POST',
        body: JSON.stringify({ answer }),
      });
      this.watch();
    } catch {
      this.finish('failed');
    }
  }

  /** Follow the call on the server: picked up, declined, missed, or hung up. */
  private watch() {
    this.poll = setInterval(async () => {
      if (this.id == null || this.closed) return;
      try {
        const call = await api<TalkCall>(`/api/talk/calls/${this.id}`);
        if (this.closed) return;
        if (call.status === 'accepted' && this.state.phase === 'ringing' && call.answer) {
          this.set({ phase: 'connecting' });
          await this.peer.accept(call.answer);
        } else if (call.status === 'declined') this.finish('declined');
        else if (call.status === 'missed') this.finish('missed');
        else if (call.status === 'ended') this.finish('ended');
      } catch {
        // A missed poll is fine; the next one tries again.
      }
    }, POLL_MS);
  }

  private onPeer(s: PeerState) {
    if (s === 'connected' && this.state.phase !== 'live') {
      this.set({ phase: 'live', connectedAt: Date.now() });
    } else if (s === 'failed') {
      this.hangUpQuietly('failed');
    }
  }

  private hangUpQuietly(reason: TalkEnd) {
    if (this.id != null && !this.closed) {
      void api(`/api/talk/calls/${this.id}/end`, { method: 'POST' }).catch(() => {});
    }
    this.finish(reason);
  }

  private finish(reason: TalkEnd) {
    if (this.closed) return;
    this.closed = true;
    if (this.poll) clearInterval(this.poll);
    if (this.levels) clearInterval(this.levels);
    this.levels = null;
    this.peer.close();
    this.set({ phase: 'ended', ended: reason });
    this.onEnd?.();
  }
}
