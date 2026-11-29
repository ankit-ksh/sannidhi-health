/** Shared by speech.ts (web) and speech.native.ts (phones). */

/** Audio made by the API (Sannidhi's chosen voice). */
export interface AudioRequest {
  url: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
}

/** A recorded answer: a Blob on web, a local file on phones (React Native FormData form). */
export type AudioClip = Blob | { uri: string; name: string; type: string };

export type Heard =
  | { kind: 'speech'; text: string; audio?: AudioClip }
  | { kind: 'silence' }
  /** The recogniser cannot work here (microphone blocked, no speech service). */
  | { kind: 'error'; error: string };

export interface ListenOptions {
  lang?: string;
  /** Pause after speech that ends the answer. Elders pause mid-thought, so not too short. */
  endOfAnswerMs?: number;
  /** No speech at all for this long counts as silence. */
  noSpeechMs?: number;
  onInterim?: (text: string) => void;
  /** Live loudness of the member's voice, 0..1 (drives the call screen). */
  onLevel?: (level: number) => void;
}
