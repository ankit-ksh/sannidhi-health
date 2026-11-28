import { StyleSheet, Text, View } from 'react-native';

import { color, font, Icon, Small, space, status } from '@sannidhi/ui';
import type { CallItem } from '@/lib/api';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';

const BAR_MAX = 120;

/** Their usual mood: the average before the latest two calls (as the alert rules use it). */
function usualMood(moods: number[]): number | null {
  const before = moods.slice(0, -2);
  if (before.length < 2) return null;
  return Math.round(before.reduce((a, b) => a + b, 0) / before.length);
}

/**
 * 30-day mood: one bar per call, fitted to the width (no sideways scrolling), a dashed line
 * at their usual mood. Amber bars are well below usual; the icon marks calls that raised
 * an alert, so the colours and the numbers always agree.
 */
export function MoodTimeline({ calls }: { calls: CallItem[] }) {
  const t = useT();
  const { shortDate } = useFormat();
  const withMood = [...calls].reverse().filter((c) => c.mood != null); // oldest → newest
  if (!withMood.length) return <Small>{t.timeline.noMood}</Small>;

  const usual = usualMood(withMood.map((c) => c.mood ?? 0));
  const summary = withMood
    .map((c) => t.timeline.point(shortDate(c.started_at), c.mood ?? 0))
    .join(', ');
  const height = (mood: number) => Math.max(6, (mood / 10) * BAR_MAX);

  return (
    <View accessible accessibilityLabel={t.timeline.a11y(summary)} style={{ gap: space.sm }}>
      <View style={styles.plot}>
        {usual != null ? (
          <View style={[styles.usual, { bottom: height(usual) + DATE_ROW }]} pointerEvents="none">
            <Text style={styles.usualText}>{t.timeline.usual(usual)}</Text>
          </View>
        ) : null}
        {withMood.map((c) => {
          const mood = c.mood ?? 0;
          const low = usual != null && mood <= usual - 2;
          const flagged = c.status === 'amber' || c.status === 'red';
          return (
            <View key={c.id} style={styles.col}>
              {flagged && c.status ? (
                <Icon name={status[c.status].icon} size={14} color={status[c.status].fg} />
              ) : null}
              <Text style={styles.value}>{mood}</Text>
              <View
                style={[
                  styles.bar,
                  { height: height(mood), backgroundColor: low ? status.amber.border : CALM },
                ]}
              />
              <Text style={styles.date} numberOfLines={1}>
                {shortDate(c.started_at)}
              </Text>
            </View>
          );
        })}
      </View>
      <Small>{t.timeline.legend}</Small>
    </View>
  );
}

const CALM = '#A9CDBE';
const DATE_ROW = 22;

/** Speech pace in the latest calls vs the member's own usual pace. */
export function SpeechPace({ calls }: { calls: CallItem[] }) {
  const t = useT();
  const rates = calls.map((c) => c.speech_rate).filter((r): r is number => r != null);
  if (rates.length < 4) return null;
  const recent = rates.slice(0, 2);
  const usual = rates.slice(2);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const change = Math.round(((avg(recent) - avg(usual)) / avg(usual)) * 100);
  const slower = change <= -10;
  return (
    <View style={[styles.pace, slower && { backgroundColor: status.amber.bg }]}>
      <Text style={styles.paceValue}>
        {change > 0 ? '+' : ''}
        {change}%
      </Text>
      <Small>{t.timeline.pace(slower)}</Small>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.xs,
    paddingTop: space.lg,
    minHeight: BAR_MAX + 56,
  },
  usual: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: color.textMuted,
    alignItems: 'flex-end',
  },
  usualText: { fontSize: 11, color: color.textMuted, marginTop: -16, backgroundColor: color.surface, paddingHorizontal: 4 },
  col: { flex: 1, maxWidth: 48, minWidth: 0, alignItems: 'center', gap: 4 },
  bar: { width: '70%', maxWidth: 30, borderRadius: 6 },
  value: { fontSize: 13, color: color.textMuted },
  date: { fontSize: 11, color: color.textMuted, height: DATE_ROW - 4 },
  pace: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: 12,
    backgroundColor: color.primarySoft,
  },
  paceValue: { fontSize: font.title, fontWeight: '800', color: color.text },
});
