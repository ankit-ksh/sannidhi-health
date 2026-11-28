import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, radius, space, useIsWide } from '@sannidhi/ui';
import { useSession } from '@/lib/session';

const ROLE_LABEL = { care_lead: 'Care Lead', care_circle: 'Care Circle', member: 'Member' } as const;

function shortName(name: string) {
  const parts = name.split(' ');
  return parts[0] === 'Dr.' ? parts.slice(0, 2).join(' ') : parts[0];
}

/** Who is signed in, and "Switch person" for the demo sign-in. Sidebar footer or top bar. */
export function Account() {
  const { user, signOut } = useSession();
  const wide = useIsWide();
  if (!user) return null;

  const switchPerson = () => {
    signOut();
    router.replace('/');
  };

  if (!wide) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Signed in as ${user.name}. Switch person`}
        onPress={switchPerson}
        style={styles.compact}>
        <Text style={styles.link}>{shortName(user.name)} · Switch</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.wide}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{user.name.replace('Dr. ', '').charAt(0)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>
          {user.name}
        </Text>
        <Text style={styles.role} numberOfLines={1}>
          {user.verified ? '✓ ' : ''}
          {ROLE_LABEL[user.role]}
        </Text>
        <Pressable accessibilityRole="button" onPress={switchPerson} hitSlop={8}>
          <Text style={styles.link}>Switch person</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  compact: { paddingHorizontal: space.md, paddingVertical: space.sm },
  wide: { flexDirection: 'row', gap: space.md, alignItems: 'center', paddingHorizontal: space.sm },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: font.body, fontWeight: '800', color: color.primary },
  name: { fontSize: font.small, fontWeight: '700', color: color.text },
  role: { fontSize: 13, color: color.textMuted },
  link: { fontSize: font.small, fontWeight: '700', color: color.primary, marginTop: 2 },
});
