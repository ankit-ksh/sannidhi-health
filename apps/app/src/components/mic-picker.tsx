import { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, color, ErrorText, type IconName, SelectMenu, space } from '@sannidhi/ui';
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

const ICONS: Record<Mic['kind'], IconName> = {
  bluetooth: 'bluetooth',
  headset: 'headset-outline',
  usb: 'mic-outline',
  builtin: 'laptop-outline',
  default: 'mic-outline',
  mic: 'mic-outline',
};

/**
 * Which microphone the call uses (web). The button names the mic and shows a live level
 * meter inside it, so you can see it hears you; the list gives each mic a short name, its
 * kind and an icon. Before the call the meter comes from its own preview of the mic
 * (`preview`); during the call it shows the call's own level. Kept on this device.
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

  // Nothing chosen yet, or the chosen mic was unplugged: the system default.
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
      <View style={styles.wrap}>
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

  return (
    <View style={styles.wrap}>
      <SelectMenu
        label={t.call.micLabel}
        icon="mic-outline"
        value={chosen}
        options={mics.map((m) =>
          m.kind === 'default'
            ? {
                value: m.id,
                label: t.call.micDefault,
                detail: m.detail ? t.call.micNow(m.detail) : undefined,
                icon: ICONS.default,
              }
            : { value: m.id, label: m.label, detail: m.detail || undefined, icon: ICONS[m.kind] },
        )}
        onChange={(id) => {
          saveMic(id);
          setValue(id);
          onChange?.(id);
        }}
        trailing={<LevelBars level={preview ? own : (level ?? 0)} label={t.call.micLevel} />}
      />
      {blocked ? <ErrorText>{t.call.micBlocked}</ErrorText> : null}
    </View>
  );
}

const BARS = [0.06, 0.16, 0.3, 0.48, 0.7];

/** Five rising bars, lit as the voice gets louder: "the mic hears you". */
function LevelBars({ level, label }: { level: number; label: string }) {
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(level * 100) }}
      style={styles.bars}>
      {BARS.map((at, i) => (
        <View
          key={at}
          style={[
            styles.bar,
            { height: 6 + i * 3 },
            level >= at && { backgroundColor: color.primary },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm, maxWidth: '100%', alignItems: 'flex-start' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 18, marginLeft: 4 },
  bar: { width: 4, borderRadius: 2, backgroundColor: color.border },
});
