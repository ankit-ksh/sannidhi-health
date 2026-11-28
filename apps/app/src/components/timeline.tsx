import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Small } from '@/components/ui';
import type { CallItem } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { color, font, space, status } from '@/lib/theme';

const BAR_MAX = 120;

/** 30-day mood timeline: one bar per call, coloured and marked by that call's status. */
export function MoodTimeline({ calls }: { calls: CallItem[] }) {
  const ordered = [...calls].reverse(); // oldest → newest
  const withMood = ordered.filter((c) => c.mood != null);
  if (!withMood.length) return <Small>No mood scores yet.</Small>;

  const summary = withMood
    .map((c) => `${shortDate(c.started_at)}: mood ${c.mood}`)
    .join(', ');

  return (
    <View accessible accessibilityLabel={`Mood over the last 30 days. ${summary}`}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.chart}>
          {withMood.map((c) => {
            const tone = c.status ? status[c.status] : status.green;
            return (
              <View key={c.id} style={styles.col}>
                <Text style={styles.value}>{c.mood}</Text>
                <View
                  style={[
                    styles.bar,
                    {
                      height: Math.max(8, ((c.mood ?? 0) / 10) * BAR_MAX),
                      backgroundColor: tone.border,
                      borderColor: tone.fg,
                    },
                  ]}>
                  {c.status !== 'green' ? (
                    <Text style={[styles.mark, { color: tone.fg }]}>{tone.icon}</Text>
                  ) : null}
                </View>
                <Text style={styles.date}>{shortDate(c.started_at)}</Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
      <Small>Mood (1–10) after each call. ! marks a call that needs attention.</Small>
    </View>
  );
}

/** Speech pace in the latest calls vs the member's own usual pace. */
export function SpeechPace({ calls }: { calls: CallItem[] }) {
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
      <Small>
        Speaking pace in the last 2 calls vs their usual
        {slower ? ' (noticeably slower)' : ''}. Measured from the voice, not the words.
      </Small>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    paddingVertical: space.sm,
    minHeight: BAR_MAX + 48,
  },
  col: { alignItems: 'center', width: 40, gap: 4 },
  bar: {
    width: 28,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 2,
  },
  mark: { fontSize: 13, fontWeight: '800' },
  value: { fontSize: 13, color: color.textMuted },
  date: { fontSize: 11, color: color.textMuted },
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
