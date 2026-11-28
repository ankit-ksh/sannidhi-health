import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, radius, Small, space, status, StatusBadge } from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { MemberSummary } from '@/lib/api';
import { useFormat } from '@/lib/format';

export function MemberCard({ m }: { m: MemberSummary }) {
  const t = useT();
  const { relativeDay } = useFormat();
  const tone = m.status ? status[m.status] : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.member.openDetails(m.name, m.status ? t.status[m.status] : '')}
      onPress={() => router.push({ pathname: '/member/[id]', params: { id: m.id } })}
      style={({ pressed }) => [
        styles.card,
        tone && { borderLeftColor: tone.border },
        pressed && { opacity: 0.9 },
      ]}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.name}>{m.name}</Text>
          <Small>
            {m.age} · {m.city}
            {m.condition ? ` · ${m.condition}` : ''}
          </Small>
        </View>
        <StatusBadge value={m.status} />
      </View>

      {m.status_reasons.length ? (
        <View style={{ gap: 2 }}>
          {m.status_reasons.map((r) => (
            <Text key={r} style={styles.reason}>
              • {r}
            </Text>
          ))}
        </View>
      ) : null}

      <View style={styles.meta}>
        {m.last_call_at ? <Small>{t.member.lastCall(relativeDay(m.last_call_at))}</Small> : null}
        {m.next_call ? <Small>{t.member.nextCall(relativeDay(m.next_call))}</Small> : null}
        {m.open_alerts ? (
          <Small style={{ color: color.danger, fontWeight: '700' }}>
            {t.member.openAlerts(m.open_alerts)}
          </Small>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderLeftWidth: 6,
    borderColor: color.border,
    padding: space.lg,
    gap: space.md,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  name: { fontSize: font.large, fontWeight: '700', color: color.text },
  reason: { fontSize: font.small, color: color.text },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.xs },
});
