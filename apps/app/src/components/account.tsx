import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type AccountSlot, color, font, HOVER, Icon, radius, space } from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { User } from '@/lib/api';
import { useSession } from '@/lib/session';

/** First letter of the name itself, skipping a title like "Dr." or "डॉ.". */
export function initial(name: string) {
  const words = name.split(' ').filter((w) => !w.endsWith('.'));
  return Array.from(words[0] ?? name)[0] ?? '';
}

export function Avatar({ user, size = 40 }: { user: User; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.avatarText, { fontSize: size * 0.42 }]}>{initial(user.name)}</Text>
    </View>
  );
}

/**
 * Who is signed in: one row that opens their Profile (where "Switch person" lives).
 * Avatar only in the collapsed rail and on phones, where it opens Settings (with the
 * profile at its top), like a chat app.
 */
export function Account({ collapsed, wide }: AccountSlot) {
  const t = useT();
  const { user } = useSession();
  const pathname = usePathname();
  if (!user) return null;
  const active = wide
    ? pathname.startsWith('/profile')
    : ['/settings', '/profile'].some((p) => pathname.startsWith(p));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={wide ? t.account.openProfile(user.name) : t.nav.settings}
      onPress={() => router.navigate(wide ? '/profile' : '/settings')}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.row,
        (collapsed || !wide) && styles.rowCompact,
        (pressed || hovered || active) && {
          backgroundColor: wide ? HOVER : 'rgba(255,255,255,0.16)',
        },
      ]}>
      <Avatar user={user} size={collapsed || !wide ? 34 : 40} />
      {collapsed || !wide ? null : (
        <>
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>
              {user.name}
            </Text>
            <Text style={styles.role} numberOfLines={1}>
              {t.role[user.role]}
            </Text>
          </View>
          <Icon name="chevron-forward" size={18} color={color.textMuted} />
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'center',
    padding: space.sm,
    borderRadius: radius.md,
  },
  rowCompact: { padding: space.xs, alignSelf: 'center' },
  avatar: { backgroundColor: color.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '800', color: color.primary },
  name: { fontSize: font.small, fontWeight: '700', color: color.text },
  role: { fontSize: 13, color: color.textMuted },
});
