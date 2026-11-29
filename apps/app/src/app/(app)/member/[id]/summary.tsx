import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Card,
  color,
  Columns,
  DateField,
  Dots,
  ErrorState,
  ErrorText,
  font,
  Icon,
  type IconName,
  Section,
  Segmented,
  Small,
  space,
} from '@sannidhi/ui';
import { MemberSection } from '@/components/member-frame';
import { AllMeasures, MeasureChart, type MeasureKey, measuresIn } from '@/components/timeline';
import { useT } from '@/i18n';
import { istDay, useFormat } from '@/lib/format';
import { useRangeSummary, useRedoSummary } from '@/lib/queries';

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
  const [chart, setChart] = useState<MeasureKey | 'all'>('all');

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
  const redo = useRedoSummary(id, range);
  const data = summary.data;
  const measures = data ? measuresIn(data) : [];
  // A measure this period has no numbers for falls back to the overview.
  const shown = chart !== 'all' && !measures.includes(chart) ? 'all' : chart;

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
                  {summary.isFetching ? <Dots size="sm" /> : null}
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
                    value={`${data.stats.mood.toFixed(1)}/10`}
                    trend={trendOf(data.stats.mood_change)}
                  />
                ) : null}
                {data.stats.sleep != null ? (
                  <Stat
                    icon="moon-outline"
                    label={t.summary.sleep}
                    value={t.summary.hours(data.stats.sleep.toFixed(1))}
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
                  measures.length ? (
                    <Section title={t.summary.chart}>
                      <Card style={{ gap: space.lg }}>
                        {measures.length > 1 ? (
                          <Segmented
                            label={t.summary.show}
                            value={shown}
                            onChange={setChart}
                            options={[
                              { value: 'all' as const, label: t.summary.all },
                              ...measures.map((k) => ({
                                value: k,
                                label: t.timeline.measures[k],
                              })),
                            ]}
                          />
                        ) : null}
                        {shown === 'all' && measures.length > 1 ? (
                          <AllMeasures summary={data} measures={measures} onPick={setChart} />
                        ) : (
                          <MeasureChart
                            summary={data}
                            measure={shown === 'all' ? measures[0] : shown}
                          />
                        )}
                      </Card>
                    </Section>
                  ) : null
                }
                side={
                  <>
                    {data.text ? (
                      <Section title={t.summary.written}>
                        <Card style={{ gap: space.sm }}>
                          <Text style={[styles.body, redo.isPending && { opacity: 0.5 }]}>
                            {data.text}
                          </Text>
                          {data.source === 'ai' || data.can_redo ? (
                            <View style={styles.foot}>
                              <View style={{ flex: 1, gap: 2 }}>
                                {data.source === 'ai' ? (
                                  <View style={styles.source}>
                                    <Icon
                                      name="sparkles-outline"
                                      size={14}
                                      color={color.textMuted}
                                    />
                                    <Small>{t.summary.byAi}</Small>
                                  </View>
                                ) : null}
                                {data.made_at ? (
                                  <Small>{t.summary.madeAt(f.relativeDay(data.made_at))}</Small>
                                ) : null}
                              </View>
                              {data.can_redo ? (
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={t.summary.redo}
                                  accessibilityState={{ busy: redo.isPending }}
                                  disabled={redo.isPending}
                                  onPress={() => redo.mutate()}
                                  hitSlop={6}
                                  style={({
                                    hovered,
                                    pressed,
                                  }: {
                                    hovered?: boolean;
                                    pressed: boolean;
                                  }) => [
                                    styles.redo,
                                    (hovered || pressed) && { backgroundColor: color.primarySoft },
                                  ]}>
                                  {redo.isPending ? (
                                    <ActivityIndicator size="small" color={color.primary} />
                                  ) : (
                                    <Icon name="refresh" size={18} color={color.primary} />
                                  )}
                                </Pressable>
                              ) : null}
                            </View>
                          ) : null}
                        </Card>
                      </Section>
                    ) : null}
                    {data.quotes.length ? (
                      <Section title={t.summary.words}>
                        <Card style={{ gap: space.md }}>
                          {data.quotes.map((q) => (
                            <View key={`${q.day}-${q.text}`} style={{ gap: 2 }}>
                              <Text style={styles.quote}>“{q.text}”</Text>
                              <Small>{f.fullDate(q.day)}</Small>
                            </View>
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
    paddingVertical: space.md,
    gap: space.xs,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  statLabel: { fontSize: font.small, color: color.textMuted },
  statValue: { fontSize: font.hero, fontWeight: '700', color: color.text },
  trend: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  trendText: { fontSize: font.small, color: color.textMuted },
  body: { fontSize: font.body, color: color.text, lineHeight: 28 },
  source: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  redo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quote: {
    fontSize: font.body,
    fontStyle: 'italic',
    color: color.text,
    lineHeight: 27,
  },
});
