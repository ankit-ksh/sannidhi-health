import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, color, font, Icon, Page, Section, Small, space } from '@sannidhi/ui';
import { Avatar } from '@/components/account';
import { useT } from '@/i18n';
import { useSession } from '@/lib/session';

/** Who you are signed in as. Demo sign-in: switch person here. */
export default function ProfilePage() {
  const t = useT();
  const { user, signOut } = useSession();
  if (!user) return null;

  const switchPerson = () => {
    signOut();
    router.replace('/start');
  };

  return (
    <Page title={t.profile.title} subtitle={t.profile.subtitle}>
      <Card style={styles.card}>
        <Avatar user={user} size={72} />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={styles.name}>{user.name}</Text>
          <View style={styles.role}>
            {user.verified ? (
              <Icon name="checkmark-circle" size={18} color={color.primary} label={t.common.verified} />
            ) : null}
            <Body muted>{t.role[user.role]}</Body>
          </View>
          {user.title ? <Small>{user.title}</Small> : null}
        </View>
      </Card>

      <Section title={t.profile.switchPerson} hint={t.profile.switchHint}>
        <View style={{ alignItems: 'flex-start' }}>
          <Button label={t.profile.switchPerson} variant="secondary" onPress={switchPerson} />
        </View>
      </Section>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  name: { fontSize: font.title, fontWeight: '800', color: color.text },
  role: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
