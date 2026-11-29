/**
 * Phones in Expo Go have no Web Audio, so the app is silent there for now (calls use the
 * phone's own dialer and ringtone). The same API, so callers need no checks.
 */
export type Cue = 'connected' | 'ended' | 'message' | 'sent' | 'alert' | 'saved';

export const canPlaySounds = false;

export function soundsOn() {
  return false;
}

export function setSoundsOn(_on: boolean) {}

export function ring(): () => void {
  return () => {};
}

export function callerTune(): () => void {
  return () => {};
}

export function cue(_name: Cue) {}
