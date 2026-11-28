import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Card, color, Columns, font, Icon, type IconName, radius, Section, Small, space } from '@sannidhi/ui';
import { MemberSection } from '@/components/member-frame';
import { useT } from '@/i18n';
import type { CallItem } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useTrend } from '@/lib/queries';

type Trend = 'up' | 'down' | 'steady';

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Earlier half vs later half of the period; small moves count as steady. */
function trendOf(values: number[], threshold: number): Trend | null {
  if (values.length < 4) return null;
  const half = Math.floor(values.length / 2);
  const change = avg(values.slice(half)) - avg(values.slice(0, half));
  if (Math.abs(change) < threshold) return 'steady';
  return change > 0 ? 'up' : 'down';
}

/** The numbers behind the summary, from calls oldest first. */
function summarise(callsNewestFirst: CallItem[]) {
  const calls = [...callsNewestFirst].reverse();
  const moods = calls.map((c) => c.mood).filter((m): m is number => m != null);
  const sleeps = calls.map((c) => c.sleep_hours).filter((h): h is number => h != null);
  const meds = calls.map((c) => c.meds_taken).filter((m): m is boolean => m != null);
  return {
    count: calls.length,
    mood: moods.length ? round1(avg(moods)) : null,
    moodTrend: trendOf(moods, 1),
    sleep: sleeps.length ? round1(avg(sleeps)) : null,
    sleepTrend: trendOf(sleeps, 1),
    medsTaken: meds.filter(Boolean).length,
    medsKnown: meds.length,
    // Newest first, each thing said shown once.
    quotes: callsNewestFirst
      .filter((c, i, all) => c.key_quote && all.findIndex((o) => o.key_quote === c.key_quote) === i)
      .slice(0, 3),
  };
}

/** How the last month went for one member, across all calls, in a few numbers and words. */
export default function MemberSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const { relativeDay } = useFormat();
  const trend = useTrend(id);

  return (
    <MemberSection id={id} title={t.summary.title} subtitle={t.summary.subtitle}>
      {(m) => {
        if (!trend.data) return null;
        if (!trend.data.length) return <Small>{t.summary.none}</Small>;
        const s = summarise(trend.data);
        return (
          <>
            <View style={styles.stats}>
              <Stat icon="call-outline" label={t.summary.calls} value={String(s.count)} />
              {s.mood != null ? (
                <Stat icon="happy-outline" label={t.summary.mood} value={`${s.mood}/10`} trend={s.moodTrend} />
              ) : null}
              {s.sleep != null ? (
                <Stat icon="moon-outline" label={t.summary.sleep} value={t.summary.hours(s.sleep)} trend={s.sleepTrend} />
              ) : null}
              {s.medsKnown ? (
                <Stat
                  icon="medkit-outline"
                  label={t.summary.meds}
                  value={t.summary.medsOf(s.medsTaken, s.medsKnown)}
                />
              ) : null}
            </View>

            <Columns
              main={
                <Section title={t.summary.changed}>
                  <Card>
                    {m.status_reasons.length ? (
                      m.status_reasons.map((r) => (
                        <Text key={r} style={styles.body}>
                          • {r}
                        </Text>
                      ))
                    ) : (
                      <Text style={styles.body}>{t.summary.nothingChanged}</Text>
                    )}
                  </Card>
                </Section>
              }
              side={
                s.quotes.length ? (
                  <Section title={t.summary.words}>
                    <Card style={{ gap: space.lg }}>
                      {s.quotes.map((c) => (
                        <View key={c.id} style={{ gap: 2 }}>
                          <Text style={styles.quote}>“{c.key_quote}”</Text>
                          <Small>{relativeDay(c.started_at)}</Small>
                        </View>
                      ))}
                    </Card>
                  </Section>
                ) : null
              }
            />
          </>
        );
      }}
    </MemberSection>
  );
}

function Stat({
  icon,
  label,
  value,
  trend,
}: {
  icon: IconName;
  label: string;
  value: string;
  trend?: Trend | null;
}) {
  const t = useT();
  const trendText = trend ? t.summary[trend] : null;
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}${trendText ? `. ${trendText}` : ''}`}
      style={styles.stat}>
      <View style={styles.statHead}>
        <Icon name={icon} size={18} color={color.textMuted} />
        <Text style={styles.statLabel}>{label}</Text>
      </View>
      <Text style={styles.statValue}>{value}</Text>
      {trendText ? (
        <View style={styles.trend}>
          <Icon
            name={trend === 'up' ? 'trending-up' : trend === 'down' ? 'trending-down' : 'remove'}
            size={16}
            color={color.textMuted}
          />
          <Text style={styles.trendText}>{trendText}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  stat: {
    flexGrow: 1,
    flexBasis: 180,
    padding: space.lg,
    gap: space.xs,
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
  },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  statLabel: { fontSize: font.small, color: color.textMuted },
  statValue: { fontSize: font.hero, fontWeight: '700', color: color.text },
  trend: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  trendText: { fontSize: font.small, color: color.textMuted },
  body: { fontSize: font.body, color: color.text, lineHeight: 28 },
  quote: { fontSize: font.body, fontStyle: 'italic', color: color.text, lineHeight: 27 },
});
