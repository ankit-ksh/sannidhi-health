import {
  api,
  API_URL,
  authHeaders,
  type CallResult,
  type CallStart,
  type CallTurn,
} from '@/lib/api';

import { AnswerRecorder } from './recorder';
import {
  type AudioClip,
  canListen,
  canSpeak,
  listenOnce,
  playAudio,
  prepareListening,
  speak,
  stopSpeaking,
} from './speech';

export type CallPhase =
  'idle' | 'connecting' | 'speaking' | 'listening' | 'thinking' | 'finishing' | 'ended' | 'error';

export interface CaptionLine {
  who: 'sannidhi' | 'member';
  text: string;
}

export interface CallState {
  phase: CallPhase;
  lines: CaptionLine[];
  interim: string;
  /** Live loudness of the member's voice while listening, 0..1. */
  level: number;
  /** The mic is off: Sannidhi waits and hears nothing until it is turned back on. */
  muted: boolean;
  /** Sannidhi's voice at full volume (on) or quieter, for holding the phone to the ear. */
  speaker: boolean;
  /** When the call connected (ms), for the call timer. */
  connectedAt: number | null;
  result: CallResult | null;
  error: string | null;
}

const INITIAL: CallState = {
  phase: 'idle',
  lines: [],
  interim: '',
  level: 0,
  muted: false,
  speaker: true,
  connectedAt: null,
  result: null,
  error: null,
};

/**
 * One in-app check-in, independent of React: Sannidhi speaks, the member answers by voice
 * (or by typing where the browser cannot listen), the API runs the conversation, and the call
 * is scored when it ends. Subscribe for state; the UI only renders it.
 */
export class CheckInCall {
  /** False where answers cannot be heard (e.g. Expo Go): the member types instead. */
  voice = canListen() && canSpeak();
  private state: CallState = INITIAL;
  private listeners = new Set<() => void>();
  private id: string | null = null;
  private slow = false;
  private startedAt = 0;
  private active = false;
  private recorder: AnswerRecorder | null = null;
  private cancelListen: (() => void) | null = null;
  /** Answers recorded by the phone's recogniser (the web uses AnswerRecorder instead). */
  private clips: AudioClip[] = [];

  constructor(
    private readonly memberId: string,
    private readonly onFinished?: () => void,
  ) {}

  // ---------- store ----------

  getState = () => this.state;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(patch: Partial<CallState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  private add(line: CaptionLine) {
    this.set({ lines: [...this.state.lines, line] });
  }

  private fail(e: unknown) {
    this.active = false;
    this.cancelListen?.();
    this.recorder?.close();
    stopSpeaking();
    this.set({ phase: 'error', error: (e as Error).message ?? String(e) });
  }

  // ---------- actions ----------

  start = async () => {
    if (this.active) return;
    this.set({ ...INITIAL, phase: 'connecting', speaker: this.state.speaker });
    this.clips = [];
    if (this.voice) this.voice = await prepareListening().catch(() => false);
    if (this.voice && AnswerRecorder.supported()) {
      const recorder = new AnswerRecorder();
      try {
        await recorder.open();
        this.recorder = recorder;
      } catch {
        // No mic permission for recording: the call still works, without speech markers.
        this.recorder = null;
      }
    }
    try {
      const begin = await api<CallStart>('/api/calls/start', {
        method: 'POST',
        body: JSON.stringify({ member_id: this.memberId }),
      });
      this.id = begin.call_id;
      this.slow = begin.slow_voice;
      this.startedAt = Date.now();
      this.active = true;
      this.set({ connectedAt: this.startedAt });
      await this.respond(begin);
    } catch (e) {
      this.fail(e);
    }
  };

  /** A typed answer (browsers without speech recognition). */
  sendTyped = (text: string) => this.turn({ text });

  /** Mic off: stop hearing now; back on: listen again if it is the member's turn. */
  toggleMute = () => {
    const muted = !this.state.muted;
    this.set({ muted, interim: '', level: 0 });
    if (muted) this.stopListening();
    else if (this.active && this.voice && this.state.phase === 'listening') void this.listen();
  };

  toggleSpeaker = () => this.set({ speaker: !this.state.speaker });

  private stopListening() {
    this.cancelListen?.();
    this.cancelListen = null;
    this.recorder?.stop();
  }

  end = async () => {
    if (!this.active || !this.id) return;
    this.active = false;
    this.cancelListen?.();
    this.recorder?.stop();
    stopSpeaking();
    this.set({ phase: 'finishing', interim: '' });
    const form = new FormData();
    form.append('duration_s', String(Math.round((Date.now() - this.startedAt) / 1000)));
    form.append('channel', 'app');
    this.recorder?.segments.forEach((wav, i) => form.append('segments', wav, `answer-${i}.wav`));
    this.clips.forEach((clip, i) => {
      if (clip instanceof Blob) form.append('segments', clip, `answer-${i}.wav`);
      // React Native's FormData takes a local file as { uri, name, type }.
      else form.append('segments', { ...clip, name: `answer-${i}.wav` } as unknown as Blob);
    });
    this.recorder?.close();
    try {
      const result = await api<CallResult>(`/api/calls/${this.id}/finish`, {
        method: 'POST',
        body: form,
      });
      this.set({ phase: 'ended', result });
      this.onFinished?.();
    } catch (e) {
      this.fail(e);
    }
  };

  // ---------- loop ----------

  /** Say Sannidhi's line, then finish or wait for the member. */
  private async respond(turn: CallTurn) {
    this.add({ who: 'sannidhi', text: turn.reply.text });
    this.set({ phase: 'speaking' });
    await this.say(turn);
    if (!this.active) return;
    if (turn.done) return this.end();
    this.set({ phase: 'listening' });
    if (this.voice && !this.state.muted) await this.listen();
  }

  /** In the voice chosen on the admin page when there is one, else the device's own. */
  private async say(turn: CallTurn) {
    const volume = this.state.speaker ? 1 : 0.5;
    const n = turn.reply.voice;
    if (n != null && this.id) {
      try {
        await playAudio(
          { url: `${API_URL}/api/calls/${this.id}/voice/${n}`, headers: authHeaders() },
          { volume },
        );
        return;
      } catch {
        if (!this.active) return; // ended while the audio was loading
      }
    }
    await speak(turn.reply.text, { slow: this.slow, volume });
  }

  private async listen() {
    this.recorder?.start();
    const onLevel = (level: number) => this.set({ level });
    // The web measures loudness from its own recorder; phones get it from the recogniser.
    if (this.recorder) this.recorder.onLevel = onLevel;
    const handle = listenOnce({
      onInterim: (interim) => this.set({ interim }),
      onLevel: this.recorder ? undefined : onLevel,
    });
    // Cancelling (mute, end) settles this listen with nothing, so it never hangs.
    const cancelled = new Promise<null>((resolve) => {
      this.cancelListen = () => {
        handle.cancel();
        resolve(null);
      };
    });
    const heard = await Promise.race([handle.result, cancelled]);
    if (!heard) return;
    this.cancelListen = null;
    this.recorder?.stop();
    this.set({ interim: '', level: 0 });
    if (heard.kind === 'speech' && heard.audio) this.clips.push(heard.audio);
    if (!this.active) return;
    await this.turn(heard.kind === 'speech' ? { text: heard.text } : { event: 'silence' });
  }

  private async turn(body: { text?: string; event?: 'silence' }) {
    if (!this.active || !this.id) return;
    if (body.text) this.add({ who: 'member', text: body.text });
    this.set({ phase: 'thinking' });
    try {
      const next = await api<CallTurn>(`/api/calls/${this.id}/turn`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      await this.respond(next);
    } catch (e) {
      this.fail(e);
    }
  }
}
