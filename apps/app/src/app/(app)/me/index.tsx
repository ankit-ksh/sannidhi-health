import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Card, color, font, Icon, Page, radius, space } from '@sannidhi/ui';
import { QueryView } from '@/components/query-view';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useChats, useMyRecord } from '@/lib/queries';

/**
 * Member home: one big action. Large text, nothing to read or type.
 */
export default function MemberHome() {
  const t = useT();
  const { relativeDay } = useFormat();
  const { members, detail } = useMyRecord();
  const family = useChats({ size: 20 }).data?.items.find((c) => c.kind === 'group');

  return (
    <Page home>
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

                {family ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.chat.messageFamilyA11y}
                    onPress={() => router.push({ pathname: '/messages', params: { chat: family.id } })}
                    style={({ pressed }) => [styles.family, pressed && { opacity: 0.85 }]}>
                    <Icon name="chatbubbles" size={30} color={color.primary} />
                    <Text style={styles.familyText}>{t.chat.messageFamily}</Text>
                    {family.unread ? (
                      <View style={styles.familyBadge}>
                        <Text style={styles.familyBadgeText}>{family.unread}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                ) : null}

                {m.next_call ? (
                  <Card style={styles.info}>
                    <Body>{t.me.nextCall(relativeDay(m.next_call))}</Body>
                    <Body muted>{t.me.callsYou}</Body>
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
    paddingHorizontal: space.xxl,
  },
  talkText: { fontSize: 28, fontWeight: '800', color: color.primaryText, textAlign: 'center' },
  // A soft filled panel (not the page's hairline block, whose rule would bend at the corners).
  info: {
    width: '100%',
    maxWidth: 520,
    padding: space.lg,
    borderRadius: radius.lg,
    borderBottomWidth: 0,
    backgroundColor: color.bg,
  },
  family: {
    width: '100%',
    maxWidth: 520,
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: color.primary,
    backgroundColor: color.surface,
  },
  familyText: { fontSize: 24, fontWeight: '800', color: color.primary },
  familyBadge: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 15,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  familyBadgeText: { fontSize: font.body, fontWeight: '800', color: color.primaryText },
  safety: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
});
