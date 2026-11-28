import { useQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Body,
  Brand,
  Breadcrumbs,
  Card,
  color,
  ErrorState,
  font,
  H1,
  H2,
  Icon,
  Loading,
  radius,
  Screen,
  Small,
  space,
} from '@sannidhi/ui';
import { initial } from '@/components/account';
import { LanguageMenu } from '@/components/language-choice';
import { useT } from '@/i18n';
import { api, type Role, type User } from '@/lib/api';
import { homeFor, useSession } from '@/lib/session';

const ORDER: Role[] = ['care_lead', 'care_circle', 'member'];

/** Demo sign-in: choose who you are. Log in and sign up replace this later. */
export default function Start() {
  const t = useT();
  const { user, signIn } = useSession();
  const users = useQuery({ queryKey: ['demo-users'], queryFn: () => api<User[]>('/api/demo/users') });

  if (user) return <Redirect href={homeFor(user.role)} />;

  const choose = (u: User) => {
    signIn(u);
    router.replace(homeFor(u.role));
  };

  return (
    <Screen>
      <View style={styles.top}>
        {Platform.OS === 'web' ? (
          <Breadcrumbs
            items={[
              { label: t.common.home, onPress: () => router.navigate('/') },
              { label: t.welcome.demoTitle },
            ]}
          />
        ) : (
          <Brand />
        )}
        <LanguageMenu />
      </View>
      <H1>{t.welcome.demoTitle}</H1>
      <Card style={styles.demoNote}>
        <Body>{t.welcome.demoHint}</Body>
      </Card>

      {users.isPending ? <Loading label={t.welcome.loadingPeople} /> : null}
      {users.isError ? <ErrorState message={t.welcome.apiDown} onRetry={() => users.refetch()} /> : null}

      {users.data
        ? ORDER.map((role) => (
            <View key={role} style={{ gap: space.sm }}>
              <H2>{t.welcome.groups[role].title}</H2>
              <Small>{t.welcome.groups[role].hint}</Small>
              <View style={styles.grid}>
                {users.data
                  .filter((u) => u.role === role)
                  .map((u) => (
                    <Pressable
                      key={u.id}
                      accessibilityRole="button"
                      accessibilityLabel={t.welcome.continueAs(u.name, u.title)}
                      onPress={() => choose(u)}
                      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                        styles.person,
                        (pressed || hovered) && { borderColor: color.primary },
                      ]}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initial(u.name)}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.personName}>{u.name}</Text>
                        <Small>{u.title}</Small>
                      </View>
                      {u.verified ? (
                        <Icon name="checkmark-circle" size={20} color={color.primary} label={t.common.verified} />
                      ) : null}
                      <Icon name="chevron-forward" size={20} color={color.textMuted} />
                    </Pressable>
                  ))}
              </View>
            </View>
          ))
        : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { zIndex: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.md },
  demoNote: { backgroundColor: color.primarySoft, borderColor: color.primarySoft },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  person: {
    flexGrow: 1,
    flexBasis: 260,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    minHeight: 72,
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: font.large, fontWeight: '700', color: color.primary },
  personName: { fontSize: font.body, fontWeight: '700', color: color.text },
});
