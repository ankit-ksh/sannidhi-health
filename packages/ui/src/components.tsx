import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from './icon';
import { color, font, layout, radius, space, status, touch, type Status } from './tokens';

/** A full screen on its own (sign-in, the call): handles the safe area itself. */
export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <Content scroll={scroll}>{children}</Content>
    </SafeAreaView>
  );
}

/** A page inside the AppShell: the shell owns the safe area and navigation. */
export function Page({
  title,
  subtitle,
  actions,
  children,
  scroll = true,
  wide = false,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  /** Allow a wider content area (for pages that use Columns). */
  wide?: boolean;
}) {
  return (
    <View style={styles.screen}>
      <Content scroll={scroll} wide={wide}>
        {title ? <PageHeader title={title} subtitle={subtitle} actions={actions} /> : null}
        {children}
      </Content>
    </View>
  );
}

function Content({
  children,
  scroll,
  wide = false,
}: {
  children: ReactNode;
  scroll: boolean;
  wide?: boolean;
}) {
  const body = (
    <View style={[styles.content, wide && { maxWidth: layout.contentWide }]}>{children}</View>
  );
  return scroll ? <ScrollView contentContainerStyle={styles.scroll}>{body}</ScrollView> : body;
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <View style={styles.pageHeader}>
      <View style={{ flex: 1, gap: space.xs, minWidth: 200 }}>
        <H1>{title}</H1>
        {subtitle ? <Body muted>{subtitle}</Body> : null}
      </View>
      {actions ? <Row>{actions}</Row> : null}
    </View>
  );
}

/**
 * Two columns side by side when there is room, stacked otherwise. Measures its own width,
 * so it behaves the same with or without a sidebar.
 */
export function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  const [width, setWidth] = useState(0);
  const sideBySide = width >= layout.columns;
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.columns, sideBySide && styles.columnsRow]}>
      <View style={[styles.column, sideBySide && { flex: 3 }]}>{main}</View>
      <View style={[styles.column, sideBySide && { flex: 2 }]}>{side}</View>
    </View>
  );
}

/** A titled group of content: the most repeated pattern on every page. */
export function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <H2>{title}</H2>
      {hint ? <Body muted>{hint}</Body> : null}
      {children}
    </View>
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
      <Icon name={s.icon} size={size === 'lg' ? 20 : 17} color={s.fg} />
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

/** Label above a form field. */
export function FieldLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

/** The one text input style: large type, clear border, multiline grows from `minHeight`. */
export function TextField({
  minHeight,
  style,
  ...props
}: TextInputProps & { minHeight?: number }) {
  return (
    <TextInput
      placeholderTextColor={color.textMuted}
      {...props}
      style={[styles.input, props.multiline && styles.inputMulti, minHeight ? { minHeight } : null, style]}
    />
  );
}

/** Inline validation or request error. Renders nothing when there is no message. */
export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <Text accessibilityRole="alert" style={styles.error}>
      {children}
    </Text>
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
  pageHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: space.md,
    paddingBottom: space.sm,
  },
  section: { gap: space.md },
  columns: { gap: space.xl },
  columnsRow: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { gap: space.xl, minWidth: 0 },
  content: {
    width: '100%',
    maxWidth: layout.content,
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
  label: { fontSize: font.small, fontWeight: '700', color: color.text, marginTop: space.sm },
  input: {
    minHeight: touch,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontSize: font.body,
    color: color.text,
    backgroundColor: color.surface,
  },
  inputMulti: { minHeight: 90, paddingVertical: space.md, textAlignVertical: 'top' },
  error: { fontSize: font.small, color: color.danger, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
});
