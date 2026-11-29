import { RecordingPresets, useAudioRecorder } from 'expo-audio';
import { useEffect, useState } from 'react';

import { type IconName, SelectMenu } from '@sannidhi/ui';
import { useT } from '@/i18n';

interface Route {
  uid: string;
  name: string;
  type: string;
}

type Kind = 'bluetooth' | 'wired' | 'phone';

const kindOf = (r: Route): Kind =>
  /bluetooth|sco|hfp/i.test(`${r.type} ${r.name}`)
    ? 'bluetooth'
    : /wired|headset|headphone|usb|external/i.test(`${r.type} ${r.name}`)
      ? 'wired'
      : 'phone';

const ICONS: Record<Kind, IconName> = {
  bluetooth: 'bluetooth',
  wired: 'headset-outline',
  phone: 'phone-portrait-outline',
};

/**
 * When a headset or Bluetooth device is connected besides the phone itself, pick which
 * one the call uses (it carries both the voice and the sound). With only the phone, it
 * shows nothing: the Speaker button switches earpiece and loudspeaker instead.
 */
export function PhoneRoute() {
  const t = useT();
  const recorder = useAudioRecorder(RecordingPresets.LOW_QUALITY);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [chosen, setChosen] = useState('');

  useEffect(() => {
    // The phone does not announce new devices to us, so look again every few seconds.
    const look = () => {
      try {
        setRoutes(recorder.getAvailableInputs());
      } catch {
        setRoutes([]);
      }
    };
    look();
    const timer = setInterval(look, 3000);
    return () => clearInterval(timer);
  }, [recorder]);

  if (routes.length < 2) return null;
  const value = routes.some((r) => r.uid === chosen) ? chosen : routes[0].uid;
  const label = (r: Route) => {
    const kind = kindOf(r);
    if (kind === 'phone') return t.call.routePhone;
    return r.name || (kind === 'wired' ? t.call.routeWired : r.type);
  };

  return (
    <SelectMenu
      label={t.call.routeLabel}
      icon="headset-outline"
      value={value}
      options={routes.map((r) => ({ value: r.uid, label: label(r), icon: ICONS[kindOf(r)] }))}
      onChange={(uid) => {
        try {
          recorder.setInput(uid);
          setChosen(uid);
        } catch {
          /* this phone cannot switch (Android 9 and older): it keeps the system's choice */
        }
      }}
    />
  );
}
