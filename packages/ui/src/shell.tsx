import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { color, font, layout, radius, space, touch } from './tokens';

export interface NavItem {
  key: string;
  label: string;
  /** A short glyph or emoji; keeps the package free of icon-font dependencies. */
  icon: string;
  active: boolean;
  onPress: () => void;
  /** Count shown next to the label (e.g. open alerts). Hidden when 0. */
  badge?: number;
}

/** True when there is room for a sidebar (tablet landscape, desktop web). */
export function useIsWide() {
  return useWindowDimensions().width >= layout.wide;
}

/**
 * The app frame. Router-agnostic: the app passes nav items with `active` and `onPress`.
 * Wide: sidebar with brand, navigation and an account footer. Narrow: top bar plus tabs.
 */
export function AppShell({
  nav,
  account,
  children,
}: {
  nav: NavItem[];
  /** Who is signed in and how to switch; shown in the sidebar footer or the top bar. */
  account: ReactNode;
  children: ReactNode;
}) {
  const wide = useIsWide();
  if (wide) {
    return (
      <SafeAreaView style={styles.wideRoot} edges={['top', 'bottom', 'left']}>
        <View style={styles.sidebar} accessibilityRole="menu">
          <Brand />
          <View style={styles.navList}>
            {nav.map((item) => (
              <SidebarItem key={item.key} item={item} />
            ))}
          </View>
          <View style={styles.sidebarFooter}>{account}</View>
        </View>
        <View style={styles.main}>{children}</View>
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={styles.narrowRoot} edges={['top', 'left', 'right']}>
      <View style={styles.topBar}>
        <Brand compact />
        {account}
      </View>
      {nav.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabsScroll}
          contentContainerStyle={styles.tabs}>
          {nav.map((item) => (
            <TabItem key={item.key} item={item} />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.main}>{children}</View>
    </SafeAreaView>
  );
}

function Brand({ compact }: { compact?: boolean }) {
  return (
    <View style={styles.brand} accessibilityRole="header">
      <View style={styles.logo}>
        <Text style={styles.logoText}>स</Text>
      </View>
      <View>
        <Text style={styles.brandName}>Sannidhi</Text>
        {compact ? null : <Text style={styles.brandTag}>Someone checks in</Text>}
      </View>
    </View>
  );
}

function Badge({ n, inverted }: { n?: number; inverted?: boolean }) {
  if (!n) return null;
  return (
    <View style={[styles.badge, inverted && { backgroundColor: color.primaryText }]}>
      <Text style={[styles.badgeText, inverted && { color: color.primary }]}>{n}</Text>
    </View>
  );
}

function SidebarItem({ item }: { item: NavItem }) {
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityState={{ selected: item.active }}
      accessibilityLabel={item.badge ? `${item.label}, ${item.badge} new` : item.label}
      onPress={item.onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.navItem,
        (hovered || pressed) && !item.active && { backgroundColor: color.bg },
        item.active && styles.navItemActive,
      ]}>
      <Text style={styles.navIcon}>{item.icon}</Text>
      <Text style={[styles.navLabel, item.active && styles.navLabelActive]}>{item.label}</Text>
      <Badge n={item.badge} inverted={item.active} />
    </Pressable>
  );
}

function TabItem({ item }: { item: NavItem }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: item.active }}
      onPress={item.onPress}
      style={[styles.tab, item.active && styles.tabActive]}>
      <Text style={styles.navIcon}>{item.icon}</Text>
      <Text style={[styles.tabLabel, item.active && { color: color.primaryText }]}>
        {item.label}
      </Text>
      <Badge n={item.badge} inverted={item.active} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wideRoot: { flex: 1, flexDirection: 'row', backgroundColor: color.bg },
  narrowRoot: { flex: 1, backgroundColor: color.bg },
  main: { flex: 1 },
  sidebar: {
    width: layout.sidebar,
    backgroundColor: color.surface,
    borderRightWidth: 1,
    borderRightColor: color.border,
    paddingVertical: space.xl,
    paddingHorizontal: space.md,
    gap: space.xl,
  },
  navList: { gap: space.xs, flex: 1 },
  sidebarFooter: { borderTopWidth: 1, borderTopColor: color.border, paddingTop: space.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.sm },
  logo: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { color: color.primaryText, fontSize: font.large, fontWeight: '800' },
  brandName: { fontSize: font.large, fontWeight: '800', color: color.text },
  brandTag: { fontSize: 13, color: color.textMuted },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
  },
  navItemActive: { backgroundColor: color.primary },
  navIcon: { fontSize: font.body, width: 24, textAlign: 'center' },
  navLabel: { flex: 1, fontSize: font.body, fontWeight: '600', color: color.text },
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    backgroundColor: color.surface,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  tabsScroll: { flexGrow: 0, backgroundColor: color.surface },
  tabs: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.sm },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: touch - 8,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
  },
  tabActive: { backgroundColor: color.primary, borderColor: color.primary },
  tabLabel: { fontSize: font.small, fontWeight: '700', color: color.text },
});
