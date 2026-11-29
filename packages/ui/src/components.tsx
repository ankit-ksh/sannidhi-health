import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './icon';
import { Dots } from './loader';
import { Logo } from './logo';
import { usePhoneFrame } from './shell';
import { useUiText } from './text';
import { color, font, layout, radius, space, status, touch, type Status } from './tokens';

/** One step in the breadcrumb trail. The last one is the current page (no onPress). */
export interface Crumb {
  label: string;
  onPress?: () => void;
}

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
  crumbs,
  home,
  back,
  fab,
  plain,
  children,
  scroll = true,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Where this page sits, e.g. Members › Ravi Sharma. Shown above the title. */
  crumbs?: Crumb[];
  /** A home tab: phones show the brand in the top bar and keep the greeting below it. */
  home?: boolean;
  /** Phones: a back arrow for a page opened from the top bar (Alerts, Settings). */
  back?: () => void;
  /** The page's main "new" action: a floating round button on phones, a button otherwise. */
  fab?: FabAction;
  /** Phones: a white page instead of the warm one, for a screen that is one surface (an open chat). */
  plain?: boolean;
  children: ReactNode;
  scroll?: boolean;
}) {
  const phone = usePhoneFrame();
  const insets = useSafeAreaInsets();
  if (phone) {
    // Chat-app style: the title (or back and where you are) in the green bar; the
    // frame's icons only on top-level pages; no breadcrumbs, and tab pages lose the
    // explanatory subtitle (it is clutter on a small screen).
    const up = crumbs && crumbs.length > 1 ? crumbs[crumbs.length - 2]?.onPress : back;
    const barTitle = crumbs?.length ? crumbs[crumbs.length - 1]?.label : title;
    const deep = !!up;
    // A record's details (e.g. "34 · Pune") stay; a tab's explanation goes.
    const detail = crumbs && crumbs.length > 1 ? subtitle : undefined;
    const header = home ? (
      title ? (
        <View style={styles.phoneHeader}>
          <Text accessibilityRole="header" style={styles.phoneGreeting}>
            {title}
          </Text>
          {subtitle ? <Body muted>{subtitle}</Body> : null}
          {actions ? <Row>{actions}</Row> : null}
        </View>
      ) : null
    ) : detail || actions ? (
      <View style={styles.phoneHeader}>
        {detail ? <Body muted>{detail}</Body> : null}
        {actions ? <Row>{actions}</Row> : null}
      </View>
    ) : null;
    // Android draws edge to edge, so the system no longer resizes the screen for the
    // keyboard: lift the page ourselves, so the text bar stays above it. The page starts
    // below the status bar (the shell's safe area), hence the offset.
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        keyboardVerticalOffset={insets.top}
        enabled={Platform.OS !== 'web'}
        style={[styles.screen, !plain && styles.phoneScreen]}>
        <PhoneBar
          title={home ? undefined : barTitle}
          onBack={up}
          onHome={phone.onHome}
          tools={deep ? null : phone.tools}
        />
        <Content scroll={scroll} header={header} fab={!!fab}>
          {children}
        </Content>
        {fab ? <Fab {...fab} /> : null}
      </KeyboardAvoidingView>
    );
  }
  return (
    <View style={styles.screen}>
      {crumbs?.length ? (
        // Pinned above the scrolling content, so "where am I" never scrolls away.
        <View style={styles.crumbBar}>
          <View style={styles.crumbInner}>
            {/* The rule spans the content column only, never into the sidebar's gutter. */}
            <View style={styles.crumbRule}>
              <Breadcrumbs items={crumbs} />
            </View>
          </View>
        </View>
      ) : null}
      <Content
        scroll={scroll}
        header={
          title ? (
            <PageHeader
              title={title}
              subtitle={subtitle}
              actions={
                fab ? (
                  <>
                    {actions}
                    <Button label={fab.label} icon={fab.icon} onPress={fab.onPress} />
                  </>
                ) : (
                  actions
                )
              }
            />
          ) : null
        }>
        {children}
      </Content>
    </View>
  );
}

/**
 * Every page has the same content width, so the main area never jumps between pages.
 * Changing pages: the header swaps in place; the content below fades in briefly
 * (opacity only, no movement).
 */
function Content({
  children,
  header,
  scroll,
  fab,
}: {
  children: ReactNode;
  header?: ReactNode;
  scroll: boolean;
  /** A floating button sits over the bottom: leave room so it never hides the last row. */
  fab?: boolean;
}) {
  const [shown] = useState(() => new Animated.Value(0.4));
  useEffect(() => {
    Animated.timing(shown, {
      toValue: 1,
      duration: 150,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [shown]);
  const body = (
    <View style={[styles.content, fab && styles.fabRoom, !scroll && styles.fill]}>
      {header}
      <Animated.View style={[styles.contentBody, !scroll && styles.fill, { opacity: shown }]}>
        {children}
      </Animated.View>
    </View>
  );
  // Taps on buttons work while the keyboard is open (the first tap does not just close it).
  return scroll ? (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      {body}
    </ScrollView>
  ) : (
    body
  );
}

export interface FabAction {
  icon: IconName;
  label: string;
  onPress: () => void;
}

/** A chat app's floating "new" button, bottom right, above the tabs. */
export function Fab({ icon, label, onPress }: FabAction) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }: { pressed: boolean }) => [styles.fab, pressed && { opacity: 0.85 }]}>
      <Icon name={icon} size={26} color={color.primaryText} />
    </Pressable>
  );
}

/** The green phone top bar: back or the brand, the page's name, and the frame's icons. */
function PhoneBar({
  title,
  onBack,
  onHome,
  tools,
}: {
  title?: string;
  onBack?: () => void;
  onHome: () => void;
  tools: ReactNode;
}) {
  const text = useUiText();
  return (
    <View style={styles.phoneBar}>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.back}
          onPress={onBack}
          hitSlop={8}
          style={({ pressed }: { pressed: boolean }) => [
            styles.phoneBack,
            pressed && { backgroundColor: 'rgba(255,255,255,0.16)' },
          ]}>
          <Icon name="arrow-back" size={24} color={color.primaryText} />
        </Pressable>
      ) : null}
      {title ? (
        <Text accessibilityRole="header" numberOfLines={1} style={styles.phoneTitle}>
          {title}
        </Text>
      ) : (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${text.appName}, ${text.home}`}
          onPress={onHome}
          style={styles.phoneBrand}>
          <Logo size={36} onPrimary />
          <Text style={styles.phoneTitle}>{text.appName}</Text>
        </Pressable>
      )}
      {tools}
    </View>
  );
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
 * One step deeper: a row that opens its own page (icon, title, short hint, chevron).
 * Group them in a LinkList so a page shows little and leads on, instead of showing all.
 */
export function LinkRow({
  icon,
  leading,
  title,
  hint,
  onPress,
  emphasis,
  right,
}: {
  icon?: IconName;
  /** In place of the icon, e.g. a person's avatar. */
  leading?: ReactNode;
  title: string;
  hint?: string;
  /** Without it the row is a plain setting row (e.g. with a switch on the right). */
  onPress?: () => void;
  /** Draw attention (e.g. new alerts). */
  emphasis?: boolean;
  /** In place of the chevron, e.g. a switch. */
  right?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'link' : undefined}
      accessibilityHint={hint}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.linkRow,
        onPress && (pressed || hovered) && { backgroundColor: color.bg },
      ]}>
      {leading ??
        (icon ? (
          <View style={styles.linkIcon}>
            <Icon name={icon} size={22} color={color.primary} />
          </View>
        ) : null)}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.linkTitle}>{title}</Text>
        {hint ? (
          <Text style={[styles.linkHint, emphasis && { color: color.primary, fontWeight: '700' }]}>
            {hint}
          </Text>
        ) : null}
      </View>
      {right ??
        (onPress ? <Icon name="chevron-forward" size={20} color={color.textMuted} /> : null)}
    </Pressable>
  );
}

export function LinkList({ children }: { children: ReactNode }) {
  const inPanel = useContext(PanelContext);
  return <View style={[styles.linkList, inPanel && styles.linkListInPanel]}>{children}</View>;
}

/** Inside a phone panel: a list runs to the panel's bottom edge. */
const PanelContext = createContext(false);

/** Where you are, and one tap back to any level above. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <View accessibilityRole="list" style={styles.crumbs}>
      {items.map((c, i) => {
        const last = i === items.length - 1;
        return (
          <View key={`${i}-${c.label}`} style={styles.crumb}>
            {c.onPress && !last ? (
              <Pressable
                accessibilityRole="link"
                onPress={c.onPress}
                hitSlop={8}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.crumbLink,
                  (pressed || hovered) && { backgroundColor: color.primarySoft },
                ]}>
                <Text style={styles.crumbLinkText}>{c.label}</Text>
              </Pressable>
            ) : (
              <Text
                style={styles.crumbCurrent}
                numberOfLines={1}
                accessibilityState={{ selected: last }}>
                {c.label}
              </Text>
            )}
            {last ? null : <Icon name="chevron-forward" size={16} color={color.textMuted} />}
          </View>
        );
      })}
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

/**
 * A titled group of content: the most repeated pattern on every page.
 * The title row can carry one quiet link on the right ("See all"), so the way onward sits
 * with the heading instead of floating under the list.
 */
export function Section({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  // Phones: each section is a white rounded panel on the warm page, like an app's cards.
  const panel = !!usePhoneFrame();
  return (
    <View style={[styles.section, panel && styles.panel]}>
      <View style={styles.sectionHead}>
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <H2>{title}</H2>
          {hint ? <Small>{hint}</Small> : null}
        </View>
        {action ? (
          <Pressable
            accessibilityRole="link"
            onPress={action.onPress}
            hitSlop={8}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.sectionAction,
              (pressed || hovered) && { backgroundColor: color.primarySoft },
            ]}>
            <Text style={styles.sectionActionText}>{action.label}</Text>
            <Icon name="chevron-forward" size={16} color={color.primary} />
          </Pressable>
        ) : null}
      </View>
      <PanelContext.Provider value={panel}>{children}</PanelContext.Provider>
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

export function Small({
  children,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  return (
    <Text style={[styles.small, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  // In a phone panel the panel's edge closes the block: no rule of its own.
  const inPanel = useContext(PanelContext);
  return <View style={[styles.card, inPanel && styles.cardInPanel, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  accessibilityHint,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  /** A small icon before the label. */
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = disabled || loading;
  const filled = variant === 'primary' || variant === 'danger';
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
        variant === 'danger' && styles.buttonDanger,
        pressed && { opacity: 0.85 },
        isDisabled && { opacity: 0.5 },
        style,
      ]}>
      {loading ? (
        <Dots size="sm" tint={filled ? color.primaryText : color.primary} />
      ) : (
        <>
          {icon ? (
            <Icon name={icon} size={20} color={filled ? color.primaryText : color.primary} />
          ) : null}
          <Text
            style={[
              styles.buttonText,
              filled ? { color: color.primaryText } : { color: color.primary },
            ]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** A round icon-only button (e.g. "test this key"). The label is read out, never shown. */
export function IconButton({
  icon,
  label,
  onPress,
  disabled,
  loading,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      hitSlop={4}
      // On the web the label also shows on hover.
      {...({ title: label } as object)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.iconButton,
        (pressed || hovered) && !isDisabled && { backgroundColor: color.primarySoft },
        isDisabled && { opacity: 0.4 },
      ]}>
      {loading ? (
        <Dots size="sm" tint={color.primary} />
      ) : (
        <Icon name={icon} size={22} color={color.primary} />
      )}
    </Pressable>
  );
}

/** Status is always colour + icon + word, so it works for colour-blind users too. */
export function StatusBadge({ value, size = 'md' }: { value: Status | null; size?: 'md' | 'lg' }) {
  const text = useUiText();
  if (!value) return null;
  const s = status[value];
  const label = text.status[value];
  return (
    <View accessible accessibilityLabel={text.statusA11y(label)} style={styles.badge}>
      <Icon name={s.icon} size={size === 'lg' ? 20 : 17} color={s.fg} />
      <Text style={[styles.badgeText, { color: s.fg }, size === 'lg' && { fontSize: font.large }]}>
        {label}
      </Text>
    </View>
  );
}

/**
 * The buttons under a form. Wide screens: normal-sized buttons at the bottom right, the
 * main action last (rightmost). Phones: one full-width button per row, easy to tap.
 */
export function FormActions({ children }: { children: ReactNode }) {
  const wide = useWindowDimensions().width >= layout.wide;
  return <View style={wide ? styles.formActionsWide : styles.formActionsNarrow}>{children}</View>;
}

/**
 * A choice. Several can be on (days, topics): filled when on. `single` is one-of-many
 * (language): a radio dot, so the two kinds never look alike.
 */
export function Chip({
  label,
  selected,
  onPress,
  single,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  single?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? (single ? 'radio' : 'checkbox') : 'text'}
      accessibilityState={single ? { selected: !!selected } : { checked: !!selected }}
      disabled={!onPress}
      onPress={onPress}
      style={({ hovered }: { hovered?: boolean }) => [
        styles.chip,
        single && styles.chipSingle,
        hovered && !selected && { borderColor: color.textMuted },
        selected && (single ? styles.chipSingleOn : styles.chipSelected),
      ]}>
      {single ? (
        <View style={[styles.radio, selected && styles.radioOn]}>
          {selected ? <View style={styles.radioDot} /> : null}
        </View>
      ) : null}
      <Text style={[styles.chipText, selected && !single && { color: color.primaryText }]}>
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
export function TextField({ minHeight, style, ...props }: TextInputProps & { minHeight?: number }) {
  return (
    <TextInput
      placeholderTextColor={color.textMuted}
      {...props}
      style={[
        styles.input,
        props.multiline && styles.inputMulti,
        minHeight ? { minHeight } : null,
        style,
      ]}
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

/** Shown only if loading takes a moment: quick loads don't flash a spinner. */
export function Loading({ label, delayMs = 250 }: { label?: string; delayMs?: number }) {
  const text = useUiText();
  const [visible, setVisible] = useState(delayMs === 0);
  useEffect(() => {
    if (delayMs === 0) return;
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);
  if (!visible) return <View style={styles.center} />;
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      {/* Only the dots; the words are for screen readers. */}
      <Dots size="lg" label={label ?? text.loading} />
    </View>
  );
}

/** A failed request. `message` is already in the viewer's language; default is generic. */
export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const text = useUiText();
  return (
    <Card style={{ borderColor: color.danger }}>
      <Body style={{ color: color.danger }}>{message ?? text.error}</Body>
      {onRetry ? <Button label={text.tryAgain} variant="secondary" onPress={onRetry} /> : null}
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
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: color.border,
  },
  // A list on the page: rows run edge to edge of the content, text in line with headings.
  linkList: {
    marginHorizontal: -space.lg,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  // Hides the last row's rule under the panel's rounded edge.
  linkListInPanel: { marginBottom: -space.lg - 1 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 72,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  linkIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkTitle: { fontSize: font.body, fontWeight: '700', color: color.text },
  linkHint: { fontSize: font.small, color: color.textMuted },
  crumbBar: { backgroundColor: color.surface },
  crumbRule: { borderBottomWidth: 1, borderBottomColor: color.border, paddingBottom: space.sm },
  crumbInner: {
    width: '100%',
    maxWidth: layout.content,
    alignSelf: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
  },
  crumbs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: space.xs },
  crumb: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginRight: space.xs },
  crumbLink: { paddingHorizontal: space.xs, paddingVertical: 2, borderRadius: radius.sm },
  crumbLinkText: { fontSize: font.small, fontWeight: '700', color: color.primary },
  crumbCurrent: { fontSize: font.small, color: color.textMuted, maxWidth: 320 },
  screen: { flex: 1, backgroundColor: color.surface },
  scroll: { flexGrow: 1 },
  phoneBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 60,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    backgroundColor: color.primary,
  },
  phoneBack: {
    width: 40,
    height: 40,
    marginLeft: -space.sm,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneBrand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  phoneTitle: { flex: 1, fontSize: font.large, fontWeight: '800', color: color.primaryText },
  phoneHeader: { gap: space.md },
  phoneGreeting: { fontSize: font.title, fontWeight: '800', color: color.text },
  fab: {
    position: 'absolute',
    right: space.lg,
    bottom: space.lg,
    width: 60,
    height: 60,
    borderRadius: radius.lg,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1F1D1A',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  pageHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: space.md,
    paddingBottom: space.sm,
  },
  section: { gap: space.md },
  panel: {
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    overflow: 'hidden',
  },
  phoneScreen: { backgroundColor: color.bg },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  sectionAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
  },
  sectionActionText: { fontSize: font.small, fontWeight: '700', color: color.primary },
  columns: { gap: space.xxl },
  columnsRow: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { gap: space.xxl, minWidth: 0 },
  content: {
    width: '100%',
    maxWidth: layout.content,
    alignSelf: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.xxl * 2,
    gap: space.xl,
  },
  contentBody: { gap: space.xxl },
  fill: { flex: 1, minHeight: 0, paddingBottom: space.lg },
  fabRoom: { paddingBottom: 60 + space.lg * 3 },
  h1: { fontSize: font.hero, fontWeight: '700', color: color.text },
  h2: { fontSize: font.large, fontWeight: '700', color: color.text },
  body: { fontSize: font.body, color: color.text, lineHeight: 26 },
  muted: { color: color.textMuted },
  small: { fontSize: font.small, color: color.textMuted, lineHeight: 21 },
  // Not a card: a block of content on the page, closed by a hairline rule.
  card: {
    paddingBottom: space.lg,
    gap: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  cardInPanel: { paddingBottom: 0, borderBottomWidth: 0 },
  formActionsWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: space.sm,
  },
  formActionsNarrow: { alignItems: 'stretch', gap: space.sm },
  button: {
    minHeight: touch,
    borderRadius: radius.md,
    paddingHorizontal: space.xl,
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimary: { backgroundColor: color.primary },
  buttonDanger: { backgroundColor: color.danger },
  buttonSecondary: {
    backgroundColor: color.surface,
    borderWidth: 2,
    borderColor: color.primary,
  },
  buttonGhost: { backgroundColor: 'transparent' },
  buttonText: { fontSize: font.body, fontWeight: '700' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start' },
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
  chipSingle: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md },
  chipSingleOn: { borderColor: color.primary, backgroundColor: color.primarySoft },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: color.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: color.primary },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.primary },
  chipText: { fontSize: font.small, fontWeight: '600', color: color.text },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    padding: space.xl,
  },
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
