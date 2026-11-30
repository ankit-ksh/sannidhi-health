/**
 * Phone speech: the same API as speech.ts (web), using the phone's own recogniser through
 * expo-speech-recognition and its Hindi voice through expo-speech. No keys.
 *
 * expo-speech-recognition is a native module that Expo Go does not include. There we fall
 * back to typed answers; our own build (eas build) has it and gets real voice input.
 */
import * as Speech from 'expo-speech';

import { apiError } from '@/lib/api';

import type { AudioClip, AudioRequest, Heard, ListenOptions } from './speech-types';

export type { AudioClip, AudioRequest, Heard, ListenOptions } from './speech-types';

type AudioPackage = typeof import('expo-audio');

function loadAudio(): AudioPackage | null {
  try {
    // Lazily, like recognition: an app build without expo-audio uses the phone's voice.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-audio') as AudioPackage;
  } catch {
    return null;
  }
}

const audioPackage = loadAudio();
let playing: { stop: () => void } | null = null;

/**
 * Play Sannidhi's line made by the API (a chosen voice); resolves when it ends or is
 * stopped. Throws when there is no audio, so the caller falls back to speak().
 */
export async function playAudio(req: AudioRequest, { volume = 1 } = {}) {
  if (!audioPackage || (req.method ?? 'GET') !== 'GET') {
    throw new Error('Audio playback is not available in this app build');
  }
  // Ask first: a 404 means "no voice for this line" and the player would only hang on it.
  // The API keeps the audio it made, so the player's own request is quick.
  const res = await fetch(req.url, { headers: req.headers });
  if (!res.ok) throw await apiError(res);
  playing?.stop();
  const player = audioPackage.createAudioPlayer({ uri: req.url, headers: req.headers });
  player.volume = volume;
  await new Promise<void>((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      sub.remove();
      player.remove();
      if (playing === me) playing = null;
      resolve();
    };
    const me = { stop: finish };
    playing = me;
    const sub = player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) finish();
    });
    // Never let the call hang on a player that does not report the end.
    setTimeout(finish, 60_000);
    player.play();
  });
}

type RecognitionPackage = typeof import('expo-speech-recognition');

function loadRecognition(): RecognitionPackage | null {
  try {
    // Loaded lazily: importing it in Expo Go throws because the native module is missing.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-speech-recognition') as RecognitionPackage;
  } catch {
    return null;
  }
}

const recognition = loadRecognition();
const Recognizer = recognition?.ExpoSpeechRecognitionModule ?? null;

export const canListen = () => {
  try {
    return !!Recognizer?.isRecognitionAvailable();
  } catch {
    return false;
  }
};
export const canSpeak = () => true;

/** Ask for the microphone and speech permissions once, before the call starts. */
export async function prepareListening() {
  if (!Recognizer) return false;
  const { granted } = await Recognizer.requestPermissionsAsync();
  return granted;
}

/** Phones have voices for most Indian languages, and pick the nearest one themselves. */
export async function speak(
  text: string,
  { lang = 'hi-IN', slow = false, volume = 1 } = {},
): Promise<boolean> {
  if (!text) return false;
  await Speech.stop();
  await new Promise<void>((resolve) => {
    const done = () => resolve();
    Speech.speak(text, {
      language: lang,
      rate: slow ? 0.8 : 0.95,
      volume,
      onDone: done,
      onStopped: done,
      onError: done,
    });
    // Some engines never report completion; never let the call hang on it.
    setTimeout(done, 2000 + text.length * 110);
  });
  return true;
}

export function stopSpeaking() {
  playing?.stop();
  void Speech.stop();
}

/** Listen for one answer. `result` settles once; `cancel` stops without a result. */
export function listenOnce(opts: ListenOptions = {}) {
  if (!Recognizer) throw new Error('Speech recognition is not available in this app build');
  const { lang = 'hi-IN', endOfAnswerMs = 1800, noSpeechMs = 8000 } = opts;
  const record = Recognizer.supportsRecording();

  let finalText = '';
  let interim = '';
  let audio: AudioClip | undefined;
  let settled = false;
  let stopping = false;
  let endTimer: ReturnType<typeof setTimeout> | undefined;
  let resolveResult: (r: Heard) => void = () => {};
  const result = new Promise<Heard>((resolve) => {
    resolveResult = resolve;
  });

  const subscriptions = [
    Recognizer.addListener('result', (e) => {
      clearTimeout(silenceTimer);
      const text = e.results[0]?.transcript ?? '';
      if (e.isFinal) {
        finalText = `${finalText} ${text}`.trim();
        interim = '';
      } else {
        interim = text;
      }
      opts.onInterim?.(`${finalText} ${interim}`.trim());
      clearTimeout(endTimer);
      endTimer = setTimeout(stop, endOfAnswerMs);
    }),
    Recognizer.addListener('volumechange', (e) => {
      // The phone reports roughly -2 (silence) to 10 (loud).
      opts.onLevel?.(Math.max(0, Math.min(1, (e.value + 2) / 12)));
    }),
    Recognizer.addListener('audioend', (e) => {
      if (e.uri) audio = { uri: e.uri, name: 'answer.wav', type: 'audio/wav' };
    }),
    Recognizer.addListener('error', (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') stop();
    }),
    // The phone decides when audio has really ended (and writes the file), so we settle here.
    Recognizer.addListener('end', () => settle()),
  ];

  const cleanup = () => {
    clearTimeout(endTimer);
    clearTimeout(silenceTimer);
    subscriptions.forEach((s) => s.remove());
  };
  const settle = () => {
    if (settled) return;
    settled = true;
    cleanup();
    const text = `${finalText} ${interim}`.trim();
    resolveResult(text ? { kind: 'speech', text, audio } : { kind: 'silence' });
  };
  const stop = () => {
    if (stopping || settled) return;
    stopping = true;
    Recognizer.stop();
    setTimeout(settle, 1500); // in case "end" never arrives
  };
  const silenceTimer = setTimeout(stop, noSpeechMs);

  Recognizer.start({
    lang,
    interimResults: true,
    continuous: true,
    // 16 kHz 16-bit WAV: exactly what the API's speech analysis reads.
    volumeChangeEventOptions: { enabled: !!opts.onLevel, intervalMillis: 100 },
    recordingOptions: record
      ? { persist: true, outputSampleRate: 16000, outputEncoding: 'pcmFormatInt16' }
      : undefined,
  });

  return {
    result,
    /** End the answer now with what was heard so far. */
    finish: stop,
    cancel: () => {
      settled = true;
      cleanup();
      Recognizer.abort();
    },
  };
}

/** Phones play through the route the system picks (speaker, earpiece, headset). */
export function setSpeaker(_id: string) {}
