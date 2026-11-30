import {
  api,
  API_URL,
  authHeaders,
  type CallResult,
  type CallStart,
  type CallTurn,
} from '@/lib/api';

import { saveMic, savedMic } from './mics';
import { AnswerRecorder } from './recorder';
import { setLoudspeaker } from './route';
import {
  type AudioClip,
  canListen,
  canSpeak,
  listenOnce,
  playAudio,
  prepareListening,
  setSpeaker,
  speak,
  stopSpeaking,
} from './speech';

export type CallPhase =
  'idle' | 'connecting' | 'speaking' | 'listening' | 'thinking' | 'finishing' | 'ended' | 'error';

export interface CaptionLine {
  who: 'sannidhi' | 'member';
  text: string;
}

/** Why the call fell back to typed answers, shown to the member. */
export type VoiceNotice = 'mic-blocked' | 'no-recogniser' | null;

export interface CallState {
  phase: CallPhase;
  lines: CaptionLine[];
  /** The member's words so far, while the device's recogniser hears them. */
  interim: string;
  /** The member is talking right now (shown as a live bubble). */
  hearing: boolean;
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
  notice: VoiceNotice;
  /** This device has no voice for the call's language: Sannidhi's words are shown only. */
  noVoice: boolean;
}

const INITIAL: CallState = {
  phase: 'idle',
  lines: [],
  interim: '',
  hearing: false,
  level: 0,
  muted: false,
  speaker: true,
  connectedAt: null,
  result: null,
  error: null,
  notice: null,
  noVoice: false,
};

/** No answer for this long while it is the member's turn: Sannidhi checks in. */
const SILENCE_MS = 10_000;

/**
 * One in-app check-in, independent of React. A real call, not walkie-talkie turns:
 *
 * - The microphone stays open for the whole call (web), with its own voice detection.
 * - The member can talk over Sannidhi at any time: she stops at once and listens.
 * - Each answer is turned into text on the server (Sarvam, OpenAI or Gemini) when a key
 *   is set, else by the device's own recogniser. A cough or noise is ignored; words that
 *   could not be made out get "please say that again", never a skipped turn.
 * - Silence is only silence: a blocked microphone or a missing recogniser is shown, and
 *   the call switches to typed answers.
 *
 * Subscribe for state; the UI only renders it.
 */
export class CheckInCall {
  /** False where answers cannot be heard: the member types instead. */
  voice = canListen() && canSpeak();
  private state: CallState = INITIAL;
  private listeners = new Set<() => void>();
  private id: string | null = null;
  private slow = false;
  private lang = 'hi-IN';
  /** The server turns recorded answers into text. */
  private hears = false;
  private startedAt = 0;
  private active = false;
  private mic: AnswerRecorder | null = null;
  private cancelListen: (() => void) | null = null;
  private finishListen: (() => void) | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | undefined;
  /** Bumped on every new line or interruption, so stale awaits do nothing. */
  private turnNo = 0;
  /** The line being spoken ends the call: it cannot be interrupted. */
  private lastLine = false;
  /** Answers recorded by the phone's recogniser (the web keeps them in the mic). */
  private clips: AudioClip[] = [];

  constructor(
    private readonly memberId: string,
    private readonly onFinished?: () => void,
    /** Answering a scheduled check-in: Sannidhi rang them, so she opens as the caller. */
    private readonly scheduled = false,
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
    this.stopListening();
    this.mic?.close();
    stopSpeaking();
    this.set({ phase: 'error', error: (e as Error).message ?? String(e) });
  }

  // ---------- actions ----------

  start = async () => {
    if (this.active) return;
    this.set({ ...INITIAL, phase: 'connecting', speaker: this.state.speaker });
    void setLoudspeaker(this.state.speaker);
    this.clips = [];
    if (AnswerRecorder.supported()) {
      const mic = new AnswerRecorder();
      try {
        await mic.open(savedMic());
        this.mic = mic;
        mic.handlers = {
          onSpeechStart: this.onSpeechStart,
          onFalseStart: () => {
            if (this.state.hearing) this.set({ hearing: false });
            if (this.state.phase === 'listening') this.armSilence();
          },
          onAnswer: (wav) => void this.onAnswer(wav),
          onLevel: (level) => this.set({ level }),
        };
      } catch {
        this.mic = null;
        this.voice = false;
        this.set({ notice: 'mic-blocked' });
      }
    }
    if (this.voice && !this.mic) this.voice = await prepareListening().catch(() => false);
    try {
      const begin = await api<CallStart>('/api/calls/start', {
        method: 'POST',
        body: JSON.stringify({ member_id: this.memberId, scheduled: this.scheduled }),
      });
      this.id = begin.call_id;
      this.slow = begin.slow_voice;
      this.lang = begin.language ?? 'hi-IN';
      this.hears = !!begin.hears && !!this.mic;
      // With the server hearing, any browser with a microphone can do voice.
      if (this.hears) this.voice = true;
      if (this.mic) this.mic.endOfAnswerMs = this.slow ? 1800 : 1400;
      this.startedAt = Date.now();
      this.active = true;
      this.set({ connectedAt: this.startedAt });
      await this.respond(begin);
    } catch (e) {
      this.fail(e);
    }
  };

  /** A typed answer (no voice on this device). */
  sendTyped = (text: string) => this.turn({ text });

  /** Mic off: hear nothing; back on: listen again if it is the member's turn. */
  toggleMute = () => {
    const muted = !this.state.muted;
    this.set({ muted, interim: '', level: 0, hearing: false });
    if (muted) this.stopListening();
    else if (this.active && this.voice && this.state.phase === 'listening') this.listen();
    else if (this.active && this.state.phase === 'speaking' && !this.lastLine) {
      this.mic?.setMode('interrupt');
    }
  };

  /** Phones: loudspeaker or earpiece (on the web, the speaker is picked from a list). */
  toggleSpeaker = () => {
    const speaker = !this.state.speaker;
    void setLoudspeaker(speaker);
    this.set({ speaker });
  };

  /** Use another microphone from now on (and on the next call). */
  setMic = async (id: string) => {
    saveMic(id);
    await this.mic?.switchTo(id).catch(() => {
      /* that mic could not be opened: keep the one in use */
    });
  };

  /** Hear Sannidhi on another speaker (her recorded voice; the device voice cannot move). */
  setSpeaker = (id: string) => setSpeaker(id);

  end = async () => {
    if (!this.active || !this.id) return;
    this.active = false;
    this.turnNo++;
    this.stopListening();
    stopSpeaking();
    this.set({ phase: 'finishing', interim: '', hearing: false });
    const form = new FormData();
    form.append('duration_s', String(Math.round((Date.now() - this.startedAt) / 1000)));
    form.append('channel', 'app');
    this.mic?.segments.forEach((wav, i) => form.append('segments', wav, `answer-${i}.wav`));
    this.clips.forEach((clip, i) => {
      if (clip instanceof Blob) form.append('segments', clip, `answer-${i}.wav`);
      // React Native's FormData takes a local file as { uri, name, type }.
      else form.append('segments', { ...clip, name: `answer-${i}.wav` } as unknown as Blob);
    });
    this.mic?.close();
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

  // ---------- the loop ----------

  /** Say Sannidhi's line (interruptible), then finish or hand the turn to the member. */
  private async respond(turn: CallTurn) {
    const no = ++this.turnNo;
    this.lastLine = turn.done;
    this.add({ who: 'sannidhi', text: turn.reply.text });
    this.set({ phase: 'speaking', interim: '', hearing: false });
    if (this.mic) {
      this.mic.strict = turn.reply.voice == null; // the device's voice echoes more
      this.mic.setMode(turn.done || this.state.muted || !this.voice ? 'off' : 'interrupt');
    }
    await this.say(turn, no);
    if (!this.active || no !== this.turnNo) return; // ended, or interrupted
    if (turn.done) return this.end();
    this.listen();
  }

  /** In the voice chosen on the admin page when there is one, else the device's own. */
  private async say(turn: CallTurn, no: number) {
    const volume = 1;
    const n = turn.reply.voice;
    if (n != null && this.id) {
      try {
        await playAudio(
          { url: `${API_URL}/api/calls/${this.id}/voice/${n}`, headers: authHeaders() },
          { volume },
        );
        return;
      } catch {
        if (!this.active || no !== this.turnNo) return; // stopped while loading
      }
    }
    const spoke = await speak(turn.reply.text, { lang: this.lang, slow: this.slow, volume });
    if (!spoke && !this.state.noVoice && this.active) this.set({ noVoice: true });
  }

  /**
   * The member is done: send the answer now instead of waiting for a pause, which
   * background noise (a fan, a TV) can keep from coming.
   */
  sendNow = () => {
    if (!this.active || this.state.phase !== 'listening') return;
    if (this.hears) this.mic?.finishNow();
    else this.finishListen?.();
  };

  /** The member's turn. */
  private listen() {
    this.set({ phase: 'listening' });
    if (!this.voice || this.state.muted) return;
    this.armSilence();
    if (this.hears) {
      this.mic?.setMode('listen');
      return;
    }
    void this.listenOnDevice();
  }

  /** The mic heard the member start talking. */
  private onSpeechStart = () => {
    if (!this.active) return;
    clearTimeout(this.silenceTimer);
    if (this.state.phase === 'speaking' && !this.lastLine) {
      // Talked over Sannidhi: stop her now and hear them out.
      this.turnNo++;
      stopSpeaking();
      this.set({ phase: 'listening', hearing: true });
      if (this.hears) this.mic?.setMode('listen');
      else void this.listenOnDevice();
      return;
    }
    if (this.state.phase === 'listening') this.set({ hearing: true });
  };

  /** One finished answer from the mic. */
  private async onAnswer(wav: Blob) {
    if (!this.active || !this.hears || this.state.phase !== 'listening' || !this.id) return;
    this.mic?.setMode('off');
    clearTimeout(this.silenceTimer);
    const no = ++this.turnNo;
    this.set({ phase: 'thinking', hearing: false, level: 0 });
    let text: string;
    try {
      const form = new FormData();
      form.append('audio', wav, 'answer.wav');
      ({ text } = await api<{ text: string }>(`/api/calls/${this.id}/hear`, {
        method: 'POST',
        body: form,
      }));
    } catch {
      if (this.active && no === this.turnNo) await this.turn({ event: 'unclear' });
      return;
    }
    if (!this.active || no !== this.turnNo) return;
    // Noise with no words: carry on listening as if nothing happened.
    if (!text.trim()) return this.listen();
    await this.turn({ text });
  }

  private armSilence() {
    clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => {
      if (this.active && this.state.phase === 'listening' && !this.state.hearing) {
        this.stopListening();
        void this.turn({ event: 'silence' });
      }
    }, SILENCE_MS);
  }

  private stopListening() {
    clearTimeout(this.silenceTimer);
    this.cancelListen?.();
    this.cancelListen = null;
    this.mic?.setMode('off');
  }

  /** Without server hearing: the browser's or phone's own recogniser. */
  private async listenOnDevice() {
    this.cancelListen?.();
    const no = this.turnNo;
    // The web mic still measures loudness and catches interruptions; phones get the level
    // from the recogniser.
    this.mic?.setMode('listen');
    let handle: ReturnType<typeof listenOnce>;
    try {
      handle = listenOnce({
        lang: this.lang,
        onInterim: (interim) => {
          clearTimeout(this.silenceTimer);
          this.set({ interim, hearing: !!interim });
        },
        onLevel: this.mic ? undefined : (level) => this.set({ level }),
        // The call keeps its own silence timer.
        noSpeechMs: SILENCE_MS + 2000,
        endOfAnswerMs: this.slow ? 1800 : 1400,
      });
    } catch {
      return this.toTyping('no-recogniser');
    }
    this.finishListen = handle.finish;
    const cancelled = new Promise<null>((resolve) => {
      this.cancelListen = () => {
        handle.cancel();
        resolve(null);
      };
    });
    const heard = await Promise.race([handle.result, cancelled]);
    this.finishListen = null;
    if (!heard || !this.active || no !== this.turnNo) return;
    this.cancelListen = null;
    clearTimeout(this.silenceTimer);
    this.mic?.setMode('off');
    this.set({ interim: '', level: 0, hearing: false });
    if (heard.kind === 'error') {
      return this.toTyping(heard.error === 'not-allowed' ? 'mic-blocked' : 'no-recogniser');
    }
    if (heard.kind === 'speech' && heard.audio) this.clips.push(heard.audio);
    await this.turn(heard.kind === 'speech' ? { text: heard.text } : { event: 'silence' });
  }

  private toTyping(notice: VoiceNotice) {
    this.voice = false;
    clearTimeout(this.silenceTimer);
    this.mic?.setMode('off');
    this.set({ notice, phase: 'listening', hearing: false, interim: '', level: 0 });
  }

  private async turn(body: { text?: string; event?: 'silence' | 'unclear' }) {
    if (!this.active || !this.id) return;
    clearTimeout(this.silenceTimer);
    this.mic?.setMode('off');
    if (body.text) this.add({ who: 'member', text: body.text });
    this.set({ phase: 'thinking', interim: '', hearing: false });
    try {
      const next = await api<CallTurn>(`/api/calls/${this.id}/turn`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (this.active) await this.respond(next);
    } catch (e) {
      this.fail(e);
    }
  }
}
