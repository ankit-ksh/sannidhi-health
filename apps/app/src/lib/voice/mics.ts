/**
 * Choosing the microphone and the speaker (web): the list of each, the choice kept on this
 * device, a live level meter so the member can see the mic hears them before the call
 * starts, and a short test sound for the speaker.
 */

export interface Mic {
  id: string;
  /** A short, readable name ("OnePlus Nord Buds 2r", "Built-in microphone"). */
  label: string;
  /** What kind of mic it is and where it comes from ("Bluetooth headset"). */
  detail: string;
  kind: 'bluetooth' | 'headset' | 'usb' | 'builtin' | 'default' | 'mic';
}

// Not microphones: they record what the computer plays (Sannidhi's voice included).
const LOOPBACK = /stereo mix|what u hear|wave out|loopback|monitor of/i;
const GENERIC =
  /^(headset|headphones?|microphone( array)?|external microphone|mic(rophone)? input|line in)$/i;
const HEADSET = /headset|headphone|earphone|earbud|\bbuds\b|airpods/i;
const CHIP = /realtek|intel|amd|high definition audio|conexant|cirrus|synaptics|smart sound/i;

/** Turn the system's name ("Headset (OnePlus Nord Buds 2r) (Bluetooth)") into a short
 * label and a detail line. */
export function describeMic(raw: string): Pick<Mic, 'label' | 'detail' | 'kind'> {
  // "Microphone Array (Realtek(R) Audio)": the base, then each outer bracket group.
  const groups: string[] = [];
  let base = '';
  let depth = 0;
  let cur = '';
  for (const ch of raw) {
    if (ch === '(') {
      if (depth === 0) {
        base ||= cur.trim();
        cur = '';
      } else cur += ch;
      depth++;
    } else if (ch === ')' && depth > 0) {
      depth--;
      if (depth === 0) {
        groups.push(cur.trim());
        cur = '';
      } else cur += ch;
    } else cur += ch;
  }
  base ||= cur.trim();
  base = base.replace(/\s*-\s*$/, '');

  const bluetooth = /bluetooth|hands-free|\bbt\b/i.test(raw);
  const usb = /\busb\b/i.test(raw);
  const named = groups
    .filter((g) => !/^(bluetooth|usb|hands-free.*)$/i.test(g))
    // Windows numbers repeated devices: "2- USB Audio Device".
    .map((g) => g.replace(/^\d+-\s*/, ''));
  const device = named.find((g) => !CHIP.test(g));
  const chip = named.find((g) => CHIP.test(g));

  if (bluetooth) {
    return {
      label: GENERIC.test(base) && device ? device : base,
      detail: /headphone|headset|buds|earphone|airpods/i.test(raw)
        ? 'Bluetooth headset'
        : 'Bluetooth',
      kind: 'bluetooth',
    };
  }
  // Wired or USB headphones: "Headphones (Realtek(R) Audio)", "Headset (Jabra Evolve 20)".
  if (HEADSET.test(base)) {
    return {
      label: device ?? base,
      detail: usb ? 'USB headset' : 'Headset',
      kind: 'headset',
    };
  }
  if (GENERIC.test(base) && device) {
    return { label: device, detail: usb ? `USB · ${base}` : base, kind: usb ? 'usb' : 'mic' };
  }
  if (
    /array|internal|built-?in/i.test(base + ' ' + named.join(' ')) ||
    (chip && GENERIC.test(base))
  ) {
    return { label: 'Built-in microphone', detail: chip ?? base, kind: 'builtin' };
  }
  return {
    label: base || raw,
    detail: [usb ? 'USB' : '', ...named].filter(Boolean).join(' · '),
    kind: usb ? 'usb' : 'mic',
  };
}

const KEY = 'sannidhi.micId';

export const micsSupported = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.enumerateDevices;

/**
 * The microphones, tidied: "System default" first (named after the mic it is now), then
 * each real mic once. The browser's "Communications" alias and loopback inputs such as
 * Stereo Mix (they record the speakers) are left out. Names stay generic until the page
 * may use the microphone.
 */
export async function listMics(): Promise<Mic[]> {
  return listDevices('audioinput');
}

/** The speakers and headphones, tidied the same way (browsers that can switch output). */
export async function listSpeakers(): Promise<Mic[]> {
  return speakersSupported() ? listDevices('audiooutput') : [];
}

async function listDevices(kind: 'audioinput' | 'audiooutput'): Promise<Mic[]> {
  if (!micsSupported()) return [];
  const all = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === kind && !(kind === 'audioinput' && LOOPBACK.test(d.label)),
  );
  const out: Mic[] = [];
  const def = all.find((d) => d.deviceId === 'default');
  if (def) {
    const now = describeMic(def.label.replace(/^default\s*-\s*/i, ''));
    out.push({ id: 'default', label: 'System default', detail: now.label, kind: 'default' });
  }
  all
    .filter((d) => d.deviceId !== 'default' && d.deviceId !== 'communications')
    .forEach((d, i) => {
      const info = d.label
        ? describeMic(d.label)
        : {
            label: `${kind === 'audioinput' ? 'Microphone' : 'Speaker'} ${i + 1}`,
            detail: '',
            kind: 'mic' as const,
          };
      out.push({ id: d.deviceId, ...info });
    });
  return out;
}

const SEEN_KEY = 'sannidhi.headsetsSeen';
const ROUTE_EVENT = 'sannidhi:audio-route';

const isHeadset = (d: MediaDeviceInfo) =>
  !!d.label &&
  d.deviceId !== 'default' &&
  d.deviceId !== 'communications' &&
  !(d.kind === 'audioinput' && LOOPBACK.test(d.label)) &&
  (HEADSET.test(d.label) || describeMic(d.label).kind === 'bluetooth');

/**
 * Headphones or a headset just connected: the call moves to them, the mic and the speaker
 * both (the two halves of one headset share a groupId). Each headset switches once when it
 * shows up, so picking the laptop speaker afterwards sticks until it is plugged in again.
 * Unplugged, the saved choice is gone and the call falls back to the system default.
 */
export async function switchToHeadset() {
  if (!micsSupported()) return;
  const all = await navigator.mediaDevices.enumerateDevices();
  if (!all.some((d) => d.label)) return; // names come once the mic is allowed
  let seen: string[] = [];
  try {
    seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[];
  } catch {
    /* start fresh */
  }
  const headsets = all.filter(isHeadset);
  const fresh = headsets.find((d) => !seen.includes(d.groupId || d.deviceId));
  const now = [...new Set(headsets.map((d) => d.groupId || d.deviceId))];
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(now));
  } catch {
    /* private mode */
  }
  if (!fresh) return;
  const group = (kind: MediaDeviceKind) =>
    headsets.find(
      (d) => d.kind === kind && (d.groupId || d.deviceId) === (fresh.groupId || fresh.deviceId),
    ) ?? headsets.find((d) => d.kind === kind);
  const mic = group('audioinput')?.deviceId;
  const speaker = speakersSupported() ? group('audiooutput')?.deviceId : undefined;
  if (mic) saveMic(mic);
  if (speaker) saveSpeaker(speaker);
  window.dispatchEvent(new CustomEvent(ROUTE_EVENT, { detail: { mic, speaker } }));
}

/** The call moved to a headset on its own: the pickers show it and the live call follows. */
export function onHeadsetRoute(fn: (to: { mic?: string; speaker?: string }) => void) {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => fn((e as CustomEvent<{ mic?: string; speaker?: string }>).detail);
  window.addEventListener(ROUTE_EVENT, handler);
  return () => window.removeEventListener(ROUTE_EVENT, handler);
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

const SPEAKER_KEY = 'sannidhi.speakerId';

/** Chrome, Edge and Firefox can send a page's sound to a chosen output; Safari cannot. */
export const speakersSupported = () =>
  typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;

/** The chosen speaker on this device ('' = the system default). */
export function savedSpeaker(): string {
  try {
    return localStorage.getItem(SPEAKER_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveSpeaker(id: string) {
  try {
    if (id) localStorage.setItem(SPEAKER_KEY, id);
    else localStorage.removeItem(SPEAKER_KEY);
  } catch {
    /* private mode: the choice lasts this visit */
  }
}

type Sinkable = HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };

/** Play this element on the chosen speaker; if it is gone (unplugged), the default one. */
export async function routeAudio(el: HTMLMediaElement, id = savedSpeaker()) {
  const sink = el as Sinkable;
  if (!sink.setSinkId) return;
  const target = id === 'default' ? '' : id;
  await sink.setSinkId(target).catch(() => sink.setSinkId?.('').catch(() => {}));
}

/** A short two-note chime on one speaker, so you can hear where the call will sound. */
export async function testSpeaker(id: string) {
  const rate = 24000;
  const notes = [660, 880];
  const each = 0.22;
  const samples = new Float32Array(Math.round(rate * each * notes.length));
  notes.forEach((f, n) => {
    const start = Math.round(rate * each * n);
    const len = Math.round(rate * each);
    for (let i = 0; i < len; i++) {
      const fade = Math.min(1, i / 300, (len - i) / 1200);
      samples[start + i] = Math.sin((2 * Math.PI * f * i) / rate) * 0.3 * fade;
    }
  });
  const { encodeWav } = await import('./wav');
  const url = URL.createObjectURL(encodeWav(samples, rate));
  const audio = new Audio(url);
  await routeAudio(audio, id);
  audio.onended = () => URL.revokeObjectURL(url);
  await audio.play();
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
