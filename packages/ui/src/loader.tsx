import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { color } from './tokens';

/** The one loading animation in the app: four dots bouncing in turn. */
export const loader = {
  dots: 4,
  size: { sm: 6, md: 9, lg: 12 },
  /** One full bounce of a single dot. */
  bounceMs: 360,
  /** Delay between neighbouring dots. */
  staggerMs: 120,
};

type Size = keyof typeof loader.size;

/**
 * Four dots that bounce one after another. Used for page loads, buttons that are working
 * and lists that are refreshing, so waiting always looks the same. With "reduce motion"
 * on, the dots fade gently instead of moving.
 */
export function Dots({
  size = 'md',
  tint = color.primary,
  label,
}: {
  size?: Size;
  tint?: string;
  /** Spoken by screen readers; leave out when a visible label sits next to it. */
  label?: string;
}) {
  const d = loader.size[size];
  const [values] = useState(() => Array.from({ length: loader.dots }, () => new Animated.Value(0)));
  const [still, setStill] = useState(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => alive && setStill(on));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const native = Platform.OS !== 'web';
    const half = loader.bounceMs / 2;
    const rest = loader.staggerMs * (loader.dots - 1) + loader.bounceMs * 0.6;
    const loops = values.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * loader.staggerMs),
          Animated.timing(v, {
            toValue: 1,
            duration: half,
            easing: Easing.out(Easing.quad),
            useNativeDriver: native,
          }),
          Animated.timing(v, {
            toValue: 0,
            duration: half,
            easing: Easing.in(Easing.quad),
            useNativeDriver: native,
          }),
          Animated.delay(rest - i * loader.staggerMs),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [values]);

  return (
    <View
      accessible={!!label}
      accessibilityRole={label ? 'progressbar' : undefined}
      accessibilityLabel={label}
      style={[styles.row, { gap: d * 0.6, height: d * 2.4 }]}>
      {values.map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: d,
            height: d,
            borderRadius: d / 2,
            backgroundColor: tint,
            opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
            transform: still
              ? []
              : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -d * 1.1] }) }],
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
});
