import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { color, font, radius, space, status, touch, type Status } from '@/lib/theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const body = <View style={styles.content}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {scroll ? <ScrollView contentContainerStyle={styles.scroll}>{body}</ScrollView> : body}
    </SafeAreaView>
  );
}

export function H1({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.h1}>
      {children}
    </Text>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.h2}>
      {children}
    </Text>
  );
}

export function Body({
  children,
  muted,
  style,
}: {
  children: ReactNode;
  muted?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[styles.body, muted && styles.muted, style]}>{children}</Text>;
}

export function Small({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.small, style]}>{children}</Text>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  accessibilityHint,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'ghost' && styles.buttonGhost,
        pressed && { opacity: 0.85 },
        isDisabled && { opacity: 0.5 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? color.primaryText : color.primary} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            variant === 'primary' ? { color: color.primaryText } : { color: color.primary },
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** Status is always colour + icon + word, so it works for colour-blind users too. */
export function StatusBadge({ value, size = 'md' }: { value: Status | null; size?: 'md' | 'lg' }) {
  if (!value) return null;
  const s = status[value];
  return (
    <View
      accessible
      accessibilityLabel={`Status: ${s.label}`}
      style={[
        styles.badge,
        { backgroundColor: s.bg, borderColor: s.border },
        size === 'lg' && styles.badgeLg,
      ]}>
      <Text style={[styles.badgeIcon, { color: s.fg }]}>{s.icon}</Text>
      <Text style={[styles.badgeText, { color: s.fg }, size === 'lg' && { fontSize: font.large }]}>
        {s.label}
      </Text>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'checkbox' : 'text'}
      accessibilityState={{ checked: !!selected }}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && { color: color.primaryText }]}>
        {selected ? '✓ ' : ''}
        {label}
      </Text>
    </Pressable>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator size="large" color={color.primary} />
      <Body muted>{label}</Body>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ borderColor: color.danger }}>
      <Body style={{ color: color.danger }}>Something went wrong: {message}</Body>
      {onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} /> : null}
    </Card>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <Card style={{ alignItems: 'center' }}>
      <Body>{title}</Body>
      {hint ? <Small>{hint}</Small> : null}
    </Card>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  scroll: { flexGrow: 1 },
  content: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    padding: space.lg,
    gap: space.lg,
  },
  h1: { fontSize: font.hero, fontWeight: '700', color: color.text },
  h2: { fontSize: font.title, fontWeight: '700', color: color.text, marginTop: space.sm },
  body: { fontSize: font.body, color: color.text, lineHeight: 26 },
  muted: { color: color.textMuted },
  small: { fontSize: font.small, color: color.textMuted, lineHeight: 21 },
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
    padding: space.lg,
    gap: space.md,
  },
  button: {
    minHeight: touch,
    borderRadius: radius.md,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimary: { backgroundColor: color.primary },
  buttonSecondary: {
    backgroundColor: color.surface,
    borderWidth: 2,
    borderColor: color.primary,
  },
  buttonGhost: { backgroundColor: 'transparent' },
  buttonText: { fontSize: font.body, fontWeight: '700' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: space.xs,
    paddingHorizontal: space.md,
  },
  badgeLg: { paddingVertical: space.sm, paddingHorizontal: space.lg },
  badgeIcon: { fontSize: font.body, fontWeight: '800' },
  badgeText: { fontSize: font.small, fontWeight: '700' },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  chipSelected: { backgroundColor: color.primary, borderColor: color.primary },
  chipText: { fontSize: font.small, fontWeight: '600', color: color.text },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
});
