import { useQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Card, ErrorState, H1, H2, Loading, Screen, Small } from '@/components/ui';
import { api, type Role, type User } from '@/lib/api';
import { homeFor, useSession } from '@/lib/session';
import { color, font, radius, space } from '@/lib/theme';

const GROUPS: { role: Role; title: string; hint: string }[] = [
  { role: 'care_lead', title: 'Care Lead', hint: 'Doctor or counsellor who sets the care plan' },
  { role: 'care_circle', title: 'Care Circle', hint: 'Family and friends who get alerts' },
  { role: 'member', title: 'Member', hint: 'The person Sannidhi calls' },
];

/** Demo sign-in: choose who you are. Replaced by Logto later. */
export default function Welcome() {
  const { user, signIn } = useSession();
  const users = useQuery({ queryKey: ['demo-users'], queryFn: () => api<User[]>('/api/demo/users') });

  if (user) return <Redirect href={homeFor(user.role)} />;

  const choose = (u: User) => {
    signIn(u);
    router.replace(homeFor(u.role));
  };

  return (
    <Screen>
      <View style={styles.hero}>
        <H1>Sannidhi</H1>
        <Body muted>
          AI voice check-ins that notice when someone is slipping, before it becomes a crisis.
        </Body>
      </View>

      <Card style={styles.demoNote}>
        <Body>Demo sign-in</Body>
        <Small>Pick a person to see Sannidhi from their side. Real login comes later.</Small>
      </Card>

      {users.isPending ? <Loading label="Loading demo people…" /> : null}
      {users.isError ? (
        <ErrorState
          message={`${users.error.message}. Is the API running?`}
          onRetry={() => users.refetch()}
        />
      ) : null}

      {users.data
        ? GROUPS.map((g) => (
            <View key={g.role} style={{ gap: space.sm }}>
              <H2>{g.title}</H2>
              <Small>{g.hint}</Small>
              <View style={styles.grid}>
                {users.data
                  .filter((u) => u.role === g.role)
                  .map((u) => (
                    <Pressable
                      key={u.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Continue as ${u.name}, ${u.title}`}
                      onPress={() => choose(u)}
                      style={({ pressed }) => [styles.person, pressed && { opacity: 0.85 }]}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{u.name.replace('Dr. ', '')[0]}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.personName}>
                          {u.name}
                          {u.verified ? '  ✓' : ''}
                        </Text>
                        <Small>{u.title}</Small>
                      </View>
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
  hero: { gap: space.sm, paddingTop: space.xl },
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
