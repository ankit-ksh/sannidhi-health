import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import {
  Card,
  color,
  Columns,
  DateField,
  ErrorState,
  ErrorText,
  font,
  Icon,
  type IconName,
  radius,
  Section,
  Segmented,
  Small,
  space,
} from '@sannidhi/ui';
import { MemberSection } from '@/components/member-frame';
import { MoodChart } from '@/components/timeline';
import { useT } from '@/i18n';
import { istDay, useFormat } from '@/lib/format';
import { useRangeSummary } from '@/lib/queries';

type Preset = 'week' | 'month' | 'year' | 'all' | 'custom';
type Trend = 'up' | 'down' | 'steady';

const PRESETS: Preset[] = ['week', 'month', 'year', 'all', 'custom'];
const BACK: Record<Exclude<Preset, 'all' | 'custom'>, number> = {
  week: 6,
  month: 29,
  year: 364,
};
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Second half against first half of the period; small moves count as steady. */
function trendOf(change: number | null): Trend | null {
  if (change == null) return null;
  if (Math.abs(change) < 0.5) return 'steady';
  return change > 0 ? 'up' : 'down';
}

/**
 * How a member has been over any stretch of time: pick last week, month, year, all time
 * or your own dates, and the chart, the numbers and the written summary follow.
 */
export default function MemberSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const f = useFormat();
  const today = istDay();
  const [preset, setPreset] = useState<Preset>('month');
  const [from, setFrom] = useState(istDay(29));
  const [to, setTo] = useState(today);

  const customOk = DAY_RE.test(from) && DAY_RE.test(to) && from <= to;
  const range =
    preset === 'all'
      ? { end: today }
      : preset === 'custom'
        ? customOk
          ? { start: from, end: to }
          : { start: istDay(29), end: today }
        : { start: istDay(BACK[preset]), end: today };
  const summary = useRangeSummary(id, range);
  const data = summary.data;

  const subtitle = range.start
    ? t.summary.range(f.fullDate(range.start), f.fullDate(range.end))
    : t.summary.upTo(f.fullDate(range.end));

  return (
    <MemberSection id={id} title={t.summary.title} subtitle={subtitle}>
      {() => (
        <>
          <View style={styles.controls}>
            <Segmented
              label={t.summary.period}
              value={preset}
              onChange={setPreset}
              options={PRESETS.map((p) => ({
                value: p,
                label: t.summary.presets[p],
              }))}
            />
            {preset === 'custom' ? (
              <View style={{ gap: space.xs }}>
                <View style={styles.dates}>
                  <DateField
                    label={t.summary.from}
                    value={from}
                    onChange={setFrom}
                    max={to || today}
                  />
                  <DateField
                    label={t.summary.to}
                    value={to}
                    onChange={setTo}
                    min={from}
                    max={today}
                  />
                  {summary.isFetching ? <ActivityIndicator color={color.primary} /> : null}
                </View>
                {DAY_RE.test(from) && DAY_RE.test(to) && from > to ? (
                  <ErrorText>{t.summary.badRange}</ErrorText>
                ) : null}
              </View>
            ) : null}
          </View>

          {summary.isError ? (
            <ErrorState onRetry={() => void summary.refetch()} />
          ) : !data ? null : !data.stats.calls ? (
            <Small>{t.summary.none}</Small>
          ) : (
            <View style={[{ gap: space.xl }, summary.isFetching && { opacity: 0.6 }]}>
              <View style={styles.stats}>
                <Stat
                  icon="call-outline"
                  label={t.summary.calls}
                  value={String(data.stats.calls)}
                />
                {data.stats.mood != null ? (
                  <Stat
                    icon="happy-outline"
                    label={t.summary.mood}
                    value={`${data.stats.mood}/10`}
                    trend={trendOf(data.stats.mood_change)}
                  />
                ) : null}
                {data.stats.sleep != null ? (
                  <Stat
                    icon="moon-outline"
                    label={t.summary.sleep}
                    value={t.summary.hours(data.stats.sleep)}
                    trend={trendOf(data.stats.sleep_change)}
                  />
                ) : null}
                {data.stats.meds_known ? (
                  <Stat
                    icon="medkit-outline"
                    label={t.summary.meds}
                    value={t.summary.medsOf(data.stats.meds_taken, data.stats.meds_known)}
                  />
                ) : null}
              </View>

              <Columns
                main={
                  data.points.some((p) => p.mood != null) ? (
                    <Section title={t.summary.chart}>
                      <Card>
                        <MoodChart summary={data} />
                      </Card>
                    </Section>
                  ) : null
                }
                side={
                  <>
                    {data.text ? (
                      <Section title={t.summary.written}>
                        <Card style={{ gap: space.sm }}>
                          <Text style={styles.body}>{data.text}</Text>
                          <View style={styles.source}>
                            <Icon
                              name={
                                data.source === 'ai' ? 'sparkles-outline' : 'calculator-outline'
                              }
                              size={14}
                              color={color.textMuted}
                            />
                            <Small>
                              {data.source === 'ai' ? t.summary.byAi : t.summary.byNumbers}
                            </Small>
                          </View>
                        </Card>
                      </Section>
                    ) : null}
                    {data.quotes.length ? (
                      <Section title={t.summary.words}>
                        <Card style={{ gap: space.md }}>
                          {data.quotes.map((q) => (
                            <Text key={q} style={styles.quote}>
                              “{q}”
                            </Text>
                          ))}
                        </Card>
                      </Section>
                    ) : null}
                  </>
                }
              />
            </View>
          )}
        </>
      )}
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
  controls: { gap: space.md },
  dates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: space.md,
  },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  stat: {
    flexGrow: 1,
    flexBasis: 160,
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
  source: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  quote: {
    fontSize: font.body,
    fontStyle: 'italic',
    color: color.text,
    lineHeight: 27,
  },
});
