import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Card, color, font, Page, radius, Small, space } from '@sannidhi/ui';
import { QueryView } from '@/components/query-view';
import { relativeDay } from '@/lib/format';
import { useMyRecord } from '@/lib/queries';

/**
 * Member home: one big action. Large text, Hindi first, nothing to read or type.
 */
export default function MemberHome() {
  const { members, detail } = useMyRecord();

  return (
    <Page>
      <QueryView query={members}>
        {() => (
          <QueryView query={detail}>
            {(m) => (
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
            Calls ko rokna hai? Kisi bhi call par “band karo” kahiye.{'\n'}
            To stop calls, say “band karo” on any call.
          </Small>
        </View>
            )}
          </QueryView>
        )}
      </QueryView>
    </Page>
  );
}

const styles = StyleSheet.create({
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
