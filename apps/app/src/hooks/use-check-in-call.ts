import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { CheckInCall } from '@/lib/voice/check-in-call';

export type { CallPhase, CaptionLine } from '@/lib/voice/check-in-call';

/** React binding for one CheckInCall. Leaving the screen mid-call still saves the call. */
export function useCheckInCall(memberId: string, scheduled = false) {
  const queryClient = useQueryClient();
  const [call] = useState(
    () => new CheckInCall(memberId, () => void queryClient.invalidateQueries(), scheduled),
  );
  const state = useSyncExternalStore(call.subscribe, call.getState, call.getState);
  useEffect(() => () => void call.end(), [call]);
  return {
    ...state,
    voice: call.voice,
    start: call.start,
    end: call.end,
    sendTyped: call.sendTyped,
    sendNow: call.sendNow,
    toggleMute: call.toggleMute,
    toggleSpeaker: call.toggleSpeaker,
    setMic: call.setMic,
    setSpeaker: call.setSpeaker,
  };
}
