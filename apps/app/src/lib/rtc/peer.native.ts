/**
 * Phones: in-app calls need WebRTC, a native module Expo Go does not include. Until our
 * own app build adds it, phones call people on their phone number instead, and the web
 * app (also in a phone's browser) makes in-app calls.
 */

export const canTalkInApp = () => false;

export type PeerState = 'new' | 'connecting' | 'connected' | 'disconnected' | 'failed' | 'closed';

export class Peer {
  micBlocked = false;
  onState?: (state: PeerState) => void;

  offer(): Promise<string> {
    return Promise.reject(new Error('In-app calls are not available in this build'));
  }

  answer(): Promise<string> {
    return Promise.reject(new Error('In-app calls are not available in this build'));
  }

  async accept() {}

  setMuted() {}

  setVolume() {}

  close() {}
}

export function ring(): () => void {
  return () => {};
}

export function callerTune(): () => void {
  return () => {};
}
