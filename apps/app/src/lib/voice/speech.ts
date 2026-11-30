/**
 * Browser speech for the Round 2 app call: Web Speech recognition (hi-IN) and
 * speechSynthesis. No keys. When a voice is chosen on the admin page, the API makes each
 * line as audio and playAudio plays it; speechSynthesis stays the fallback.
 */

import { apiError } from '@/lib/api';

import { routeAudio, saveSpeaker } from './mics';
import type { AudioRequest, Heard, ListenOptions } from './speech-types';

export type { AudioClip, AudioRequest, Heard, ListenOptions } from './speech-types';

let playing: { audio: HTMLAudioElement; done: () => void } | null = null;

/**
 * Fetch audio from the API and play it; resolves when it ends (or is stopped). Throws when
 * there is no audio or it cannot play, so the caller can fall back to speak().
 */
export async function playAudio(req: AudioRequest, { volume = 1 } = {}) {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    throw new Error('Audio is not available here');
  }
  const res = await fetch(req.url, {
    method: req.method ?? 'GET',
    headers: req.headers,
    body: req.body,
  });
  if (!res.ok) throw await apiError(res);
  const url = URL.createObjectURL(await res.blob());
  stopAudio();
  try {
    await new Promise<void>((resolve, reject) => {
      const audio = new Audio(url);
      audio.volume = volume;
      void routeAudio(audio);
      const done = () => {
        if (playing?.audio === audio) playing = null;
        resolve();
      };
      playing = { audio, done };
      audio.onended = done;
      audio.onerror = () => reject(new Error('This audio could not be played'));
      audio.play().catch(reject);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Move Sannidhi's voice to another speaker, even mid-sentence. */
export function setSpeaker(id: string) {
  saveSpeaker(id);
  if (playing) void routeAudio(playing.audio, id);
}

function stopAudio() {
  if (!playing) return;
  const { audio, done } = playing;
  audio.pause();
  done();
}

// Minimal typing for the Web Speech API (not in TypeScript's DOM lib everywhere).
interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canListen = () => recognitionCtor() !== null;
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** The browser asks for the microphone itself when recognition starts. */
export async function prepareListening() {
  return canListen();
}

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const base = lang.split('-')[0];
  return (
    voices.find((v) => v.lang === lang && /female|swara|kalpana|lekha/i.test(v.name)) ??
    voices.find((v) => v.lang === lang) ??
    voices.find((v) => v.lang.startsWith(base))
  );
}

/**
 * Speak and resolve when done; false when this device has no voice for the language (many
 * computers have none for Tamil or Gujarati). Then nothing is said in a wrong voice: the
 * words stay on screen, with time to read them. Chrome loads voices late, so wait once.
 */
export async function speak(
  text: string,
  { lang = 'hi-IN', slow = false, volume = 1 } = {},
): Promise<boolean> {
  if (!canSpeak() || !text) return false;
  const synth = window.speechSynthesis;
  if (!synth.getVoices().length) {
    await new Promise<void>((resolve) => {
      synth.onvoiceschanged = () => resolve();
      setTimeout(resolve, 1000);
    });
  }
  synth.cancel();
  const voice = pickVoice(lang);
  if (!voice) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(8000, 1500 + text.length * 50)));
    return false;
  }
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.voice = voice;
    u.rate = slow ? 0.8 : 0.92;
    u.volume = volume;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    // Chrome can drop onend on long text; a generous timeout keeps the call moving.
    setTimeout(resolve, 2000 + text.length * 110);
    synth.speak(u);
  });
  return true;
}

export function stopSpeaking() {
  stopAudio();
  if (canSpeak()) window.speechSynthesis.cancel();
}

/**
 * Listen for one answer. `result` settles once; `finish` ends the answer now with what was
 * heard so far; `cancel` stops without a result.
 */
export function listenOnce(opts: ListenOptions = {}) {
  const Ctor = recognitionCtor();
  if (!Ctor) throw new Error('Speech recognition is not available in this browser');
  const { lang = 'hi-IN', endOfAnswerMs = 1800, noSpeechMs = 8000 } = opts;
  const rec = new Ctor();
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = true;

  let finalText = '';
  let interim = '';
  let settled = false;
  let endTimer: ReturnType<typeof setTimeout> | undefined;
  let resolveResult: (r: Heard) => void = () => {};
  const result = new Promise<Heard>((resolve) => {
    resolveResult = resolve;
  });

  const halt = () => {
    settled = true;
    clearTimeout(endTimer);
    clearTimeout(silenceTimer);
  };
  const finish = () => {
    if (settled) return;
    halt();
    try {
      rec.stop();
    } catch {
      /* already stopped */
    }
    const text = `${finalText} ${interim}`.trim();
    resolveResult(text ? { kind: 'speech', text } : { kind: 'silence' });
  };
  const silenceTimer = setTimeout(finish, noSpeechMs);

  rec.onresult = (e) => {
    clearTimeout(silenceTimer);
    interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += ` ${r[0].transcript}`;
      else interim += r[0].transcript;
    }
    opts.onInterim?.(`${finalText} ${interim}`.trim());
    clearTimeout(endTimer);
    endTimer = setTimeout(finish, endOfAnswerMs);
  };
  rec.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    if (settled) return;
    // Never pass a broken recogniser off as silence: the call switches to typing instead.
    halt();
    resolveResult({ kind: 'error', error: e.error });
  };
  // Chrome ends sessions on its own; restart until we decide the answer is over.
  rec.onend = () => {
    if (settled) return;
    try {
      rec.start();
    } catch {
      finish();
    }
  };
  rec.start();

  return {
    result,
    finish,
    cancel: () => {
      halt();
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
    },
  };
}
