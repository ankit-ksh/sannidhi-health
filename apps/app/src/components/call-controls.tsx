import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, Icon, type IconName, space } from '@sannidhi/ui';

/** "02:15" since the call connected, ticking every second; null when not on a call. */
export function useClock(since: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  if (!since) return null;
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** One round call button with its name underneath, like a phone's call screen. */
export function CallControl({
  icon,
  label,
  hint,
  onPress,
  on,
  tone = 'plain',
  disabled,
  busy,
}: {
  icon: IconName;
  label: string;
  hint?: string;
  onPress: () => void;
  /** A toggle that is switched on (muted, speaker on). */
  on?: boolean;
  tone?: 'plain' | 'start' | 'end';
  disabled?: boolean;
  busy?: boolean;
}) {
  const filled = tone !== 'plain';
  const bg = tone === 'end' ? color.danger : tone === 'start' ? color.primary : on ? color.text : color.surface;
  const fg = filled || on ? color.primaryText : color.text;
  return (
    <View style={styles.control}>
      <Pressable
        accessibilityRole={tone === 'plain' ? 'switch' : 'button'}
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ checked: tone === 'plain' ? !!on : undefined, disabled, busy }}
        disabled={disabled || busy}
        onPress={onPress}
        style={({ pressed }) => [
          styles.round,
          { backgroundColor: bg },
          !filled && !on && styles.roundPlain,
          pressed && { transform: [{ scale: 0.95 }] },
          (disabled || busy) && { opacity: 0.5 },
        ]}>
        {/* The end button is the familiar receiver turned down. */}
        <View style={tone === 'end' ? styles.hangUp : undefined}>
          <Icon name={icon} size={30} color={fg} />
        </View>
      </Pressable>
      <Text style={styles.controlLabel}>{label}</Text>
    </View>
  );
}

const ROUND = 68;

const styles = StyleSheet.create({
  control: { alignItems: 'center', gap: space.sm, width: ROUND + space.xl },
  round: {
    width: ROUND,
    height: ROUND,
    borderRadius: ROUND / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundPlain: { borderWidth: 1, borderColor: color.border },
  hangUp: { transform: [{ rotate: '135deg' }] },
  controlLabel: { fontSize: font.small, fontWeight: '600', color: color.text, textAlign: 'center' },
});
