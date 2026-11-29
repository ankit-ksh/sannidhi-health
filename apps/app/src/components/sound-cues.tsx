import { useEffect, useRef } from 'react';

import { useAlertCount, useChatUnread } from '@/lib/queries';
import { cue, type Cue } from '@/lib/sound';

/** Plays `name` when `count` goes up (not on first load, not when it goes down). */
function useRise(count: number | undefined, name: Cue) {
  const last = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (count == null) return;
    if (last.current != null && count > last.current) cue(name);
    last.current = count;
  }, [count, name]);
}

/** A small bell when a message arrives, and a short phrase when a new alert does. */
export function SoundCues() {
  useRise(useChatUnread().data?.total, 'message');
  useRise(useAlertCount().data?.new, 'alert');
  return null;
}
