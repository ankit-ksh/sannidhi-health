import { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, color, ErrorText, radius, SelectMenu, space } from '@sannidhi/ui';
import { useT } from '@/i18n';
import {
  allowMics,
  listMics,
  meter,
  type Mic,
  micsHaveNames,
  micsSupported,
  onMicsChange,
  savedMic,
  saveMic,
} from '@/lib/voice/mics';

/**
 * Which microphone the call uses (web), with a live level bar so you can see it hears you.
 * Before the call the bar comes from its own preview of the mic (`preview`); during the
 * call it shows the call's own level. The choice is kept on this device.
 */
export function MicPicker({
  preview,
  level,
  onChange,
}: {
  preview?: boolean;
  level?: number;
  onChange?: (id: string) => void;
}) {
  const t = useT();
  const [mics, setMics] = useState<Mic[]>([]);
  const [named, setNamed] = useState(false);
  const [value, setValue] = useState(savedMic);
  const [blocked, setBlocked] = useState(false);
  const [own, setOwn] = useState(0);
  const supported = Platform.OS === 'web' && micsSupported();

  const refresh = useCallback(async () => {
    const [list, hasNames] = await Promise.all([listMics(), micsHaveNames()]);
    setMics(list);
    setNamed(hasNames);
  }, []);

  useEffect(() => {
    if (!supported) return;
    void Promise.resolve().then(refresh);
    return onMicsChange(() => void refresh());
  }, [supported, refresh]);

  // The chosen mic was unplugged: show (and use) the default.
  const chosen = mics.some((m) => m.id === value) ? value : (mics[0]?.id ?? '');

  useEffect(() => {
    if (!supported || !preview || !named) return;
    let stop: (() => void) | undefined;
    let gone = false;
    meter(chosen, setOwn)
      .then((s) => (gone ? s() : (stop = s)))
      .catch(() => setBlocked(true));
    return () => {
      gone = true;
      stop?.();
      setOwn(0);
    };
  }, [supported, preview, named, chosen]);

  if (!supported) return null;

  if (!named) {
    return (
      <View style={styles.row}>
        <Button
          label={t.call.micChoose}
          icon="mic-outline"
          variant="secondary"
          onPress={() =>
            allowMics()
              .then(() => {
                setBlocked(false);
                return refresh();
              })
              .catch(() => setBlocked(true))
          }
        />
        {blocked ? <ErrorText>{t.call.micBlocked}</ErrorText> : null}
      </View>
    );
  }

  const shown = preview ? own : (level ?? 0);
  return (
    <View style={styles.row}>
      <SelectMenu
        label={t.call.micLabel}
        icon="mic-outline"
        value={chosen}
        options={mics.map((m) => ({ value: m.id, label: m.label }))}
        onChange={(id) => {
          saveMic(id);
          setValue(id);
          onChange?.(id);
        }}
      />
      <View
        accessible
        accessibilityLabel={t.call.micLevel}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(shown * 100) }}
        style={styles.meter}>
        <View style={[styles.fill, { width: `${Math.round(Math.min(1, shown) * 100)}%` }]} />
      </View>
      {blocked ? <ErrorText>{t.call.micBlocked}</ErrorText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.md,
    maxWidth: '100%',
  },
  meter: {
    width: 96,
    height: 8,
    borderRadius: radius.sm,
    backgroundColor: color.border,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: color.primary },
});
