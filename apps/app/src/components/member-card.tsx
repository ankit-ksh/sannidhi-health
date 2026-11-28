import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Small, StatusBadge } from '@/components/ui';
import type { MemberSummary } from '@/lib/api';
import { relativeDay } from '@/lib/format';
import { color, font, radius, space, status } from '@/lib/theme';

export function MemberCard({ m }: { m: MemberSummary }) {
  const tone = m.status ? status[m.status] : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${m.name}${m.status ? `, ${status[m.status].label}` : ''}. Open details`}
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
        {m.last_call_at ? <Small>Last call: {relativeDay(m.last_call_at)}</Small> : null}
        {m.next_call ? <Small>Next call: {relativeDay(m.next_call)}</Small> : null}
        {m.open_alerts ? (
          <Small style={{ color: color.danger, fontWeight: '700' }}>
            {m.open_alerts} open alert{m.open_alerts > 1 ? 's' : ''}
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
