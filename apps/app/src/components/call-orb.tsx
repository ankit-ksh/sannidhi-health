import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { color, Icon, type IconName } from '@sannidhi/ui';
import type { CallPhase } from '@/hooks/use-check-in-call';

const SIZE = 148;
// React Native Web has no native animation driver; phones use it for smooth motion.
const NATIVE_DRIVER = Platform.OS !== 'web';

const LOOK: Record<CallPhase, { icon: IconName; bg: string; fg: string; ring: string }> = {
  idle: { icon: 'call', bg: color.surface, fg: color.primary, ring: color.border },
  connecting: { icon: 'call', bg: color.surface, fg: color.primary, ring: color.border },
  speaking: { icon: 'volume-high', bg: color.primary, fg: color.primaryText, ring: color.primary },
  listening: { icon: 'mic', bg: color.primarySoft, fg: color.primary, ring: color.primary },
  thinking: { icon: 'ellipsis-horizontal', bg: color.surface, fg: color.primary, ring: color.border },
  finishing: { icon: 'cloud-upload-outline', bg: color.surface, fg: color.primary, ring: color.border },
  ended: { icon: 'checkmark', bg: color.surface, fg: color.primary, ring: color.border },
  error: { icon: 'alert', bg: color.surface, fg: color.danger, ring: color.danger },
};

/**
 * Who is talking, at a glance: a slow breathing pulse while Sannidhi speaks, a ring that
 * follows the member's voice while listening, still otherwise. Motion is gentle on purpose.
 */
export function CallOrb({ phase, level, label }: { phase: CallPhase; level: number; label: string }) {
  const [pulse] = useState(() => new Animated.Value(0));
  const [voice] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (phase !== 'speaking' && phase !== 'connecting' && phase !== 'thinking') {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [phase, pulse]);

  useEffect(() => {
    Animated.timing(voice, {
      toValue: phase === 'listening' ? level : 0,
      duration: 120,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [level, phase, voice]);

  const look = LOOK[phase];
  const ringScale = Animated.add(
    pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }),
    voice.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] }),
  );
  const ringOpacity = phase === 'speaking' || phase === 'listening' ? 0.25 : 0;

  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={label}
      style={styles.frame}>
      <Animated.View
        style={[
          styles.ring,
          { backgroundColor: look.ring, opacity: ringOpacity, transform: [{ scale: ringScale }] },
        ]}
      />
      <View style={[styles.orb, { backgroundColor: look.bg, borderColor: look.ring }]}>
        <Icon name={look.icon} size={56} color={look.fg} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: SIZE * 1.5, height: SIZE * 1.5, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  orb: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
