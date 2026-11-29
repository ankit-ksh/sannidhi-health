import { useState } from 'react';

import { Segmented } from '@sannidhi/ui';
import { useT } from '@/i18n';
import { cue, setSoundsOn, soundsOn } from '@/lib/sound';

/** Sounds on or off for this device; turning them on plays a short note to hear it. */
export function SoundChoice() {
  const t = useT();
  const [on, setOn] = useState(soundsOn);
  return (
    <Segmented
      label={t.settings.sounds}
      value={on ? 'on' : 'off'}
      options={[
        { value: 'on', label: t.settings.soundsOn },
        { value: 'off', label: t.settings.soundsOff },
      ]}
      onChange={(v) => {
        setSoundsOn(v === 'on');
        setOn(v === 'on');
        if (v === 'on') cue('saved');
      }}
    />
  );
}
