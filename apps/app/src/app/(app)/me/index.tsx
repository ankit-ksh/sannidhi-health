import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Card, color, font, Icon, Page, radius, space } from '@sannidhi/ui';
import { QueryView } from '@/components/query-view';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useMyRecord } from '@/lib/queries';

/**
 * Member home: one big action. Large text, nothing to read or type.
 */
export default function MemberHome() {
  const t = useT();
  const { relativeDay } = useFormat();
  const { members, detail } = useMyRecord();

  return (
    <Page>
      <QueryView query={members}>
        {() => (
          <QueryView query={detail}>
            {(m) => (
              <View style={styles.center}>
                <Text style={styles.greeting}>{t.me.greeting(m.preferred_name)}</Text>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.me.talkA11y}
                  onPress={() => router.push({ pathname: '/call', params: { id: m.id } })}
                  style={({ pressed }) => [styles.talk, pressed && { transform: [{ scale: 0.98 }] }]}>
                  <Icon name="call" size={60} color={color.primaryText} />
                  <Text style={styles.talkText}>{t.me.talk}</Text>
                </Pressable>

                {m.next_call ? (
                  <Card style={styles.info}>
                    <Body>{t.me.nextCall(relativeDay(m.next_call))}</Body>
                    <Body muted>{t.me.onBehalf(m.care_lead.name)}</Body>
                  </Card>
                ) : null}

                <Card style={styles.info}>
                  <View style={styles.safety}>
                    <Icon name="shield-checkmark-outline" size={24} color={color.primary} />
                    <Body style={{ flex: 1 }}>{t.me.safety}</Body>
                  </View>
                </Card>

                <Body muted style={{ textAlign: 'center' }}>{t.me.stop}</Body>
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
    gap: space.sm,
  },
  talkText: { fontSize: 30, fontWeight: '800', color: color.primaryText, textAlign: 'center' },
  info: { width: '100%', maxWidth: 520, borderRadius: radius.lg },
  safety: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
});
