/**
 * Choosing the microphone (web): the list of inputs, the choice kept on this device, and a
 * live level meter so the member can see the mic hears them before the call starts.
 */

export interface Mic {
  id: string;
  label: string;
}

const KEY = 'sannidhi.micId';

export const micsSupported = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.enumerateDevices;

/** The inputs. Names stay empty until the page may use the microphone. */
export async function listMics(): Promise<Mic[]> {
  if (!micsSupported()) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  return all
    .filter((d) => d.kind === 'audioinput')
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
}

/** Names are only shown once the browser has let the page use a microphone. */
export async function micsHaveNames() {
  if (!micsSupported()) return false;
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.some((d) => d.kind === 'audioinput' && d.label);
}

/** Ask for the microphone once, so the list gets its names. */
export async function allowMics() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  stream.getTracks().forEach((t) => t.stop());
}

export function onMicsChange(fn: () => void) {
  if (!micsSupported()) return () => {};
  navigator.mediaDevices.addEventListener('devicechange', fn);
  return () => navigator.mediaDevices.removeEventListener('devicechange', fn);
}

/** The chosen microphone on this device ('' = the system default). */
export function savedMic(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveMic(id: string) {
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the choice lasts this visit */
  }
}

/** Audio constraints for the chosen mic, the same for the call and the meter. */
export function micConstraints(id: string): MediaTrackConstraints {
  return {
    ...(id ? { deviceId: { exact: id } } : {}),
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
  };
}

/** Open the chosen mic; if it is gone (unplugged), the default one. */
export async function openMic(id: string): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: micConstraints(id) });
  } catch (e) {
    if (!id || (e as Error).name !== 'OverconstrainedError') throw e;
    return navigator.mediaDevices.getUserMedia({ audio: micConstraints('') });
  }
}

/** A live loudness meter for one mic (before the call), 0..1 about 12 times a second. */
export async function meter(id: string, onLevel: (level: number) => void) {
  const stream = await openMic(id);
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    onLevel(Math.min(1, Math.sqrt(sum / data.length) * 6));
  }, 80);
  return () => {
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };
}
