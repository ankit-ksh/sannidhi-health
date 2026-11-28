import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { useSession } from '@/lib/session';
import { color, font } from '@/lib/theme';

/** "Switch person" control for the demo sign-in. */
export function SwitchUser() {
  const { user, signOut } = useSession();
  if (!user) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Signed in as ${user.name}. Switch person`}
      onPress={() => {
        signOut();
        router.replace('/');
      }}
      style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
      <Text style={{ color: color.primary, fontSize: font.small, fontWeight: '700' }}>
        {user.name.split(' ')[0] === 'Dr.' ? user.name.split(' ').slice(0, 2).join(' ') : user.name.split(' ')[0]} · Switch
      </Text>
    </Pressable>
  );
}
