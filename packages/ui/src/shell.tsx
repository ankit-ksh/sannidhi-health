import { createContext, useContext, useState, type ReactNode } from 'react';
import {
  LayoutAnimation,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './icon';
import { Logo } from './logo';
import { useUiText } from './text';
import { color, font, layout, radius, space, touch } from './tokens';

export interface NavItem {
  key: string;
  label: string;
  icon: IconName;
  active: boolean;
  onPress: () => void;
  /** Count shown next to the label (e.g. open alerts). Hidden when 0. */
  badge?: number;
  /**
   * Where it sits in the sidebar: the main list (default), the bottom group above the
   * account, or not at all (e.g. Profile, which the account row already opens).
   * Phones show items as bottom tabs unless `tab` is false.
   */
  sidebar?: 'top' | 'bottom' | 'hidden';
  /** Show as a phone bottom tab (default true). */
  tab?: boolean;
  /** Phones: an icon in the top bar instead of a tab (e.g. Alerts, like a chat app's bell). */
  bar?: boolean;
}

/** What a page needs from the phone frame to draw its own top bar. */
export interface PhoneFrame {
  /** Tapping the brand goes home. */
  onHome: () => void;
  /** The frame's icons (alerts, your avatar), shown on top-level pages. */
  tools: ReactNode;
}

const PhoneFrameContext = createContext<PhoneFrame | null>(null);

/** Set on phones inside the AppShell: each page then draws a chat-app style top bar. */
export function usePhoneFrame() {
  return useContext(PhoneFrameContext);
}

/** True when there is room for a sidebar (tablet landscape, desktop web). */
export function useIsWide() {
  return useWindowDimensions().width >= layout.wide;
}

/** What the account slot is told about the space it has. */
export interface AccountSlot {
  /** Sidebar rail: show the avatar only. */
  collapsed: boolean;
  /** Sidebar (true) or phone top bar (false). */
  wide: boolean;
}

type HoverState = { pressed: boolean; hovered?: boolean };

const EDGES = {
  bare: ['top', 'left', 'right', 'bottom'],
  wide: ['top', 'bottom', 'left'],
  phone: ['top', 'left', 'right'],
} as const;

/** Web: the sidebar glides between rail and full width (phones use LayoutAnimation). */
const SMOOTH_WIDTH = (
  Platform.OS === 'web'
    ? {
        transitionProperty: 'width',
        transitionDuration: '220ms',
        transitionTimingFunction: 'ease',
      }
    : {}
) as ViewStyle;

/**
 * The app frame. Router-agnostic: the app passes nav items with `active` and `onPress`.
 * Wide: a sidebar that starts collapsed to an icon rail and expands on demand.
 * Narrow (phones): slim top bar plus bottom tabs. `bare` hides the frame (full-screen call).
 */
export function AppShell({
  nav,
  account,
  onHome,
  bare = false,
  focus = false,
  children,
}: {
  nav: NavItem[];
  /** Who is signed in; shown in the sidebar footer (phones use the Profile tab). */
  account: (slot: AccountSlot) => ReactNode;
  /** Tapping the brand goes home. */
  onHome: () => void;
  bare?: boolean;
  /** Phones: a screen of its own (an open chat, a call) with no tabs, like a chat app. */
  focus?: boolean;
  children: ReactNode;
}) {
  const wide = useIsWide();
  const text = useUiText();
  const [collapsed, setCollapsed] = useState(true);
  const insets = useSafeAreaInsets();

  const sidebar = wide && !bare;
  const phoneFrame = !wide && !bare;
  const tabs = nav.filter((item) => item.tab !== false && !item.bar);
  const frame: PhoneFrame | null = phoneFrame
    ? {
        onHome,
        tools: (
          <View style={styles.tools}>
            {nav
              .filter((item) => item.bar)
              .map((item) => (
                <BarItem key={item.key} item={item} />
              ))}
            {account({ collapsed: true, wide: false })}
          </View>
        ),
      }
    : null;

  // One tree in every mode: the page (children) keeps its place, so switching to full
  // screen or resizing never remounts it (a live call keeps going).
  return (
    <SafeAreaView
      style={wide ? styles.wideRoot : phoneFrame ? styles.appRoot : styles.narrowRoot}
      edges={EDGES[bare ? 'bare' : wide ? 'wide' : 'phone']}>
      {phoneFrame ? <StatusBar barStyle="light-content" /> : null}
      {sidebar ? (
        <View
          style={[styles.sidebar, SMOOTH_WIDTH, collapsed && styles.sidebarCollapsed]}
          accessibilityRole="menu">
          <View style={[styles.brandArea, collapsed && styles.centered]}>
            <Brand onPress={onHome} compact={collapsed} />
          </View>
          <View style={[styles.navList, collapsed && styles.centered]}>
            {nav
              .filter((item) => (item.sidebar ?? 'top') === 'top')
              .map((item) => (
                <SidebarItem key={item.key} item={item} collapsed={collapsed} />
              ))}
          </View>
          {/* The empty space below the menu is the toggle: click it to open or close the
                sidebar. No icon, no hover tint, no special cursor. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={collapsed ? text.expand : text.collapse}
            accessibilityState={{ expanded: !collapsed }}
            onPress={() => {
              if (Platform.OS !== 'web') LayoutAnimation.easeInEaseOut();
              setCollapsed(!collapsed);
            }}
            style={[styles.sidebarSpace, PLAIN_CURSOR]}
          />
          <View style={[styles.sidebarFooter, collapsed && styles.centered]}>
            {nav
              .filter((item) => item.sidebar === 'bottom')
              .map((item) => (
                <SidebarItem key={item.key} item={item} collapsed={collapsed} />
              ))}
            {account({ collapsed, wide: true })}
          </View>
        </View>
      ) : null}
      {/* Phones without tabs (an open chat): keep the page clear of the gesture bar. */}
      <View
        style={[
          styles.column,
          phoneFrame && focus && { paddingBottom: insets.bottom, backgroundColor: color.surface },
        ]}>
        {/* Phones: each page draws its own top bar (title or back), like a chat app. */}
        <PhoneFrameContext.Provider value={frame}>
          <View style={[styles.main, phoneFrame && styles.body]}>{children}</View>
        </PhoneFrameContext.Provider>
        {phoneFrame && !focus && tabs.length > 1 ? (
          // Phones: at most four tabs within thumb reach; the rest sit in the top bar.
          <View
            style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, space.xs) }]}
            accessibilityRole="tablist">
            {tabs.map((item) => (
              <TabItem key={item.key} item={item} />
            ))}
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

/** The logo mark and name. Used by the shell and by the landing page header. */
export function Brand({
  onPress,
  compact,
  inverted,
}: {
  onPress?: () => void;
  compact?: boolean;
  /** White name, for the green app bar. */
  inverted?: boolean;
}) {
  const text = useUiText();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${text.appName}, ${text.home}`}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.brand, compact && styles.brandCompact]}>
      <Logo size={compact ? 44 : 40} onPrimary={inverted} />
      {compact ? null : (
        <Text style={[styles.brandName, inverted && { color: color.primaryText }]}>
          {text.appName}
        </Text>
      )}
    </Pressable>
  );
}

function Badge({ n, inverted, dot }: { n?: number; inverted?: boolean; dot?: boolean }) {
  if (!n) return null;
  if (dot) return <View style={styles.dot} />;
  return (
    <View style={[styles.badge, inverted && { backgroundColor: color.primaryText }]}>
      <Text style={[styles.badgeText, inverted && { color: color.primary }]}>{n}</Text>
    </View>
  );
}

function SidebarItem({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const text = useUiText();
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityState={{ selected: item.active }}
      accessibilityLabel={item.badge ? text.newCount(item.label, item.badge) : item.label}
      onPress={item.onPress}
      style={({ pressed, hovered }: HoverState) => [
        styles.navItem,
        collapsed && styles.navItemCollapsed,
        (hovered || pressed) && !item.active && { backgroundColor: HOVER },
        item.active && styles.navItemActive,
      ]}>
      <View>
        <Icon
          name={item.icon}
          size={22}
          color={item.active ? color.primaryText : color.textMuted}
        />
        {collapsed ? (
          <View style={styles.dotAnchor}>
            <Badge n={item.badge} dot />
          </View>
        ) : null}
      </View>
      {collapsed ? null : (
        <>
          <Text numberOfLines={1} style={[styles.navLabel, item.active && styles.navLabelActive]}>
            {item.label}
          </Text>
          <Badge n={item.badge} inverted={item.active} />
        </>
      )}
    </Pressable>
  );
}

/** A round icon in the phone top bar, with a count when there is something new. */
function BarItem({ item }: { item: NavItem }) {
  const text = useUiText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: item.active }}
      accessibilityLabel={item.badge ? text.newCount(item.label, item.badge) : item.label}
      onPress={item.onPress}
      hitSlop={4}
      style={({ pressed, hovered }: HoverState) => [
        styles.barItem,
        (pressed || hovered || item.active) && { backgroundColor: 'rgba(255,255,255,0.16)' },
      ]}>
      <Icon name={item.icon} size={24} color={color.primaryText} />
      {item.badge ? (
        <View style={styles.barBadge}>
          <Text style={styles.barBadgeText}>{item.badge > 9 ? '9+' : item.badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function TabItem({ item }: { item: NavItem }) {
  const text = useUiText();
  const tint = item.active ? color.primary : color.textMuted;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: item.active }}
      accessibilityLabel={item.badge ? text.newCount(item.label, item.badge) : item.label}
      onPress={item.onPress}
      style={styles.tab}>
      {({ pressed }: { pressed: boolean }) => (
        <>
          <View
            style={[
              styles.tabIcon,
              item.active && styles.tabIconActive,
              pressed && !item.active && styles.tabIconPressed,
            ]}>
            <Icon name={item.icon} size={24} color={tint} />
            <View style={styles.dotAnchor}>
              <Badge n={item.badge} dot />
            </View>
          </View>
          <Text style={[styles.tabLabel, { color: tint }]} numberOfLines={1}>
            {item.label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** Hover on the tinted sidebar (the page's own hover colour would not show there). */
export const HOVER = 'rgba(31,29,26,0.06)';

// Clicking the sidebar's empty space toggles it; it looks and points like plain space.
const PLAIN_CURSOR = (Platform.OS === 'web' ? { cursor: 'default' } : {}) as ViewStyle;

const styles = StyleSheet.create({
  wideRoot: { flex: 1, flexDirection: 'row', backgroundColor: color.surface },
  narrowRoot: { flex: 1, backgroundColor: color.surface },
  main: { flex: 1 },
  column: { flex: 1 },
  // Docked at the left, full height, set apart by its tint and a line (no float).
  sidebar: {
    width: layout.sidebar,
    backgroundColor: color.bg,
    borderRightWidth: 1,
    borderRightColor: color.border,
    paddingVertical: space.lg,
    paddingHorizontal: space.md,
    gap: space.lg,
    overflow: 'hidden',
  },
  sidebarCollapsed: {
    width: layout.rail,
    paddingHorizontal: space.md,
    alignItems: 'center',
  },
  // Items start near the top, with clear air below the brand's divider.
  navList: {
    gap: space.xs,
    alignSelf: 'stretch',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    paddingTop: space.xxl,
  },
  centered: { alignItems: 'center' },
  brandArea: {
    alignSelf: 'stretch',
    alignItems: 'flex-start',
    paddingBottom: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  sidebarFooter: {
    alignSelf: 'stretch',
    gap: space.xs,
    borderTopWidth: 1,
    borderTopColor: color.border,
    paddingTop: space.lg,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.sm,
    minHeight: 44,
  },
  brandCompact: { paddingHorizontal: 0 },
  brandName: { fontSize: font.large, fontWeight: '800', color: color.text },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
  },
  navItemCollapsed: {
    width: 48,
    paddingHorizontal: 0,
    justifyContent: 'center',
    gap: 0,
  },
  navItemActive: { backgroundColor: color.primary },
  sidebarSpace: {
    flex: 1,
    alignSelf: 'stretch',
    marginVertical: space.sm,
    borderRadius: radius.md,
  },
  navLabel: {
    flex: 1,
    fontSize: font.body,
    fontWeight: '600',
    color: color.text,
  },
  navLabelActive: { color: color.primaryText },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: color.primaryText, fontSize: 13, fontWeight: '800' },
  dotAnchor: { position: 'absolute', top: -3, right: -5 },
  dot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: color.danger,
    borderWidth: 2,
    borderColor: color.surface,
  },
  // The phone app: green safe area and app bar, page content on the light background.
  appRoot: { flex: 1, backgroundColor: color.primary },
  body: { flex: 1, backgroundColor: color.surface },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  barItem: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barBadge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: color.danger,
    borderWidth: 2,
    borderColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: color.surface,
    borderTopWidth: 1,
    borderTopColor: color.border,
    paddingTop: space.xs,
    paddingBottom: space.xs,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: touch + 8,
  },
  tabIcon: {
    width: 56,
    height: 30,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconActive: { backgroundColor: color.primarySoft },
  tabIconPressed: { backgroundColor: color.bg },
  tabLabel: { fontSize: 13, fontWeight: '700' },
});
