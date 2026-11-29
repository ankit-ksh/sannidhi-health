import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, radius, Small, space, StatusBadge } from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { MemberSummary } from '@/lib/api';
import { useFormat } from '@/lib/format';

export function MemberCard({ m }: { m: MemberSummary }) {
  const t = useT();
  const { relativeDay } = useFormat();
  const [reason] = m.status_reasons;
  const more = m.status_reasons.length - 1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.member.openDetails(m.name, m.status ? t.status[m.status] : '')}
      onPress={() => router.push({ pathname: '/member/[id]', params: { id: m.id } })}
      style={({ pressed }) => [
        styles.card,
        pressed && { opacity: 0.9 },
      ]}>
      <View style={{ gap: space.xs }}>
        <View style={styles.top}>
          <Text style={styles.name} numberOfLines={1}>
            {m.name}
          </Text>
          <StatusBadge value={m.status} />
        </View>
        <Small>{[m.age, m.city, m.condition].filter(Boolean).join(' · ')}</Small>
      </View>

      {reason ? (
        <Text style={styles.reason} numberOfLines={2}>
          {reason}
          {more ? <Text style={styles.more}>{`  ${t.member.moreReasons(more)}`}</Text> : null}
        </Text>
      ) : null}

      <View style={styles.meta}>
        {m.last_call_at ? <Small>{t.member.lastCall(relativeDay(m.last_call_at))}</Small> : null}
        {m.open_alerts ? (
          <Small style={{ color: color.primary, fontWeight: '700' }}>
            {t.member.openAlerts(m.open_alerts)}
          </Small>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // A row on the page (not a card): full content width, a rule below.
  card: {
    marginHorizontal: -space.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { flex: 1, minWidth: 0, fontSize: font.large, fontWeight: '700', color: color.text },
  reason: { fontSize: font.body, color: color.text, lineHeight: 24 },
  more: { fontSize: font.small, color: color.textMuted, fontWeight: '600' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.xs },
});
