import { useQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SwitchUser } from '@/components/header-user';
import { Body, Card, ErrorState, Loading, Screen, Small } from '@/components/ui';
import { api, type MemberDetail, type MemberSummary } from '@/lib/api';
import { relativeDay } from '@/lib/format';
import { useSession } from '@/lib/session';
import { color, font, radius, space } from '@/lib/theme';

/**
 * Member home: one big action. Large text, Hindi first, nothing to read or type.
 */
export default function MemberHome() {
  const { user } = useSession();
  const mine = useQuery({
    queryKey: ['members'],
    queryFn: () => api<MemberSummary[]>('/api/members'),
    enabled: !!user,
  });
  const id = mine.data?.[0]?.id;
  const detail = useQuery({
    queryKey: ['member', id],
    queryFn: () => api<MemberDetail>(`/api/members/${id}`),
    enabled: !!id,
  });
  if (!user) return <Redirect href="/" />;

  const m = detail.data;

  return (
    <Screen>
      <View style={styles.top}>
        <SwitchUser />
      </View>
      {mine.isPending || (id && detail.isPending) ? <Loading /> : null}
      {mine.isError ? <ErrorState message={mine.error.message} onRetry={mine.refetch} /> : null}

      {m ? (
        <View style={styles.center}>
          <Text style={styles.greeting}>Namaste, {m.preferred_name}</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Baat karein. Talk to Sannidhi now"
            onPress={() => router.push({ pathname: '/call', params: { id: m.id } })}
            style={({ pressed }) => [styles.talk, pressed && { transform: [{ scale: 0.98 }] }]}>
            <Text style={styles.talkIcon}>🎙</Text>
            <Text style={styles.talkHi}>Baat karein</Text>
            <Text style={styles.talkEn}>Talk to Sannidhi</Text>
          </Pressable>

          {m.next_call ? (
            <Card style={styles.info}>
              <Body>Agli call: {relativeDay(m.next_call)}</Body>
              <Small>Next call from Sannidhi, on behalf of {m.care_lead.name}</Small>
            </Card>
          ) : null}

          <Card style={styles.info}>
            <Body>Sannidhi kabhi paise, OTP ya bank details nahi maangti.</Body>
            <Small>Sannidhi never asks for money, OTPs or bank details.</Small>
          </Card>

          <Small style={{ textAlign: 'center' }}>
            Calls ko rokna hai? Kisi bhi call par "band karo" kahiye.{'\n'}
            To stop calls, say "band karo" on any call.
          </Small>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-end' },
  center: { alignItems: 'center', gap: space.xl, paddingTop: space.lg },
  greeting: { fontSize: font.hero, fontWeight: '700', color: color.text, textAlign: 'center' },
  talk: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  talkIcon: { fontSize: 56 },
  talkHi: { fontSize: 34, fontWeight: '800', color: color.primaryText },
  talkEn: { fontSize: font.body, color: color.primaryText, opacity: 0.9 },
  info: { width: '100%', maxWidth: 520, borderRadius: radius.lg },
});
