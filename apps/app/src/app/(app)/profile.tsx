import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Body, color, font, Icon, LinkList, LinkRow, Page, Small, space } from '@sannidhi/ui';
import { Avatar } from '@/components/account';
import { useT } from '@/i18n';
import { goBack } from '@/lib/nav';
import { useSession } from '@/lib/session';

/** Who you are signed in as, like a chat app's profile: you in the middle, actions below. */
export default function ProfilePage() {
  const t = useT();
  const { user, signOut } = useSession();
  if (!user) return null;

  const switchPerson = () => {
    signOut();
    router.replace('/start');
  };

  return (
    <Page title={t.profile.title} subtitle={t.profile.subtitle} back={() => goBack('/settings')}>
      <View style={styles.head}>
        <Avatar user={user} size={104} />
        <Text style={styles.name}>{user.name}</Text>
        <View style={styles.role}>
          {user.verified ? (
            <Icon
              name="checkmark-circle"
              size={18}
              color={color.primary}
              label={t.common.verified}
            />
          ) : null}
          <Body muted>{t.role[user.role]}</Body>
        </View>
        {user.title ? <Small>{user.title}</Small> : null}
      </View>

      <LinkList>
        <LinkRow
          icon="swap-horizontal-outline"
          title={t.profile.switchPerson}
          hint={t.profile.switchHint}
          onPress={switchPerson}
        />
      </LinkList>
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: space.xs, paddingVertical: space.md },
  name: {
    fontSize: font.title,
    fontWeight: '800',
    color: color.text,
    textAlign: 'center',
    marginTop: space.sm,
  },
  role: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
