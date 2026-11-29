import { useState } from 'react';
import { Switch } from 'react-native';

import { color } from '@sannidhi/ui';
import { useT } from '@/i18n';
import { cue, setSoundsOn, soundsOn } from '@/lib/sound';

/** Sounds on or off for this device; turning them on plays a short note to hear it. */
export function SoundSwitch() {
  const t = useT();
  const [on, setOn] = useState(soundsOn);
  return (
    <Switch
      accessibilityLabel={t.settings.sounds}
      value={on}
      onValueChange={(v) => {
        setSoundsOn(v);
        setOn(v);
        if (v) cue('saved');
      }}
      trackColor={{ false: color.border, true: color.primary }}
      thumbColor="#FFFFFF"
      {...({ activeThumbColor: '#FFFFFF' } as object)}
    />
  );
}
