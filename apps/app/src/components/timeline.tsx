import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, Icon, type IconName, Small, space, status } from '@sannidhi/ui';
import type { RangeSummary, SummaryPoint } from '@/lib/api';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';

const BAR_MAX = 120;
const BAR_SMALL = 44;
const CALM = '#A9CDBE';
const DATE_ROW = 22;
const LABEL_WIDTH = 60; // room one date label needs

export type MeasureKey = 'mood' | 'sleep' | 'meds' | 'pace' | 'pauses';

interface Measure {
  key: MeasureKey;
  icon: IconName;
  value: (p: SummaryPoint) => number | null;
  /** The top of the scale. */
  top: (values: number[]) => number;
  show: (v: number) => string;
  /** Well off the average for the period, in the worrying direction: drawn amber. */
  off: (v: number, average: number) => boolean;
  /** Amber means "above the average" (pauses) rather than below it. */
  highIsWorse?: boolean;
}

const MEASURES: Measure[] = [
  {
    key: 'mood',
    icon: 'happy-outline',
    value: (p) => p.mood,
    top: () => 10,
    show: (v) => String(Math.round(v)),
    off: (v, avg) => v <= avg - 2,
  },
  {
    key: 'sleep',
    icon: 'moon-outline',
    value: (p) => p.sleep,
    top: (vs) => Math.max(10, ...vs),
    show: (v) => v.toFixed(1),
    off: (v, avg) => v <= avg - 1.5,
  },
  {
    key: 'meds',
    icon: 'medkit-outline',
    // Share of the calls that asked, where medicines were taken.
    value: (p) => (p.meds_known ? ((p.meds_known - p.meds_missed) / p.meds_known) * 100 : null),
    top: () => 100,
    show: (v) => `${Math.round(v)}%`,
    off: (v) => v < 100,
  },
  {
    key: 'pace',
    icon: 'speedometer-outline',
    value: (p) => p.speech_rate,
    top: (vs) => Math.max(...vs) * 1.15,
    show: (v) => v.toFixed(1),
    off: (v, avg) => v <= avg * 0.85,
  },
  {
    key: 'pauses',
    icon: 'pause-circle-outline',
    value: (p) => (p.pause_ratio == null ? null : p.pause_ratio * 100),
    top: (vs) => Math.min(100, Math.max(50, ...vs) * 1.15),
    show: (v) => `${Math.round(v)}%`,
    off: (v, avg) => v >= avg + 10,
    highIsWorse: true,
  },
];

const byKey = (key: MeasureKey) => MEASURES.find((m) => m.key === key)!;

/** The measures this period has any numbers for (and this person may see). */
export function measuresIn(summary: RangeSummary): MeasureKey[] {
  return MEASURES.filter((m) => summary.points.some((p) => m.value(p) != null)).map((m) => m.key);
}

/** The period's average, matching the numbers above the chart where there are some. */
function averageOf(m: Measure, summary: RangeSummary): number | null {
  if (m.key === 'mood') return summary.stats.mood;
  if (m.key === 'sleep') return summary.stats.sleep;
  if (m.key === 'meds')
    return summary.stats.meds_known
      ? (summary.stats.meds_taken / summary.stats.meds_known) * 100
      : null;
  let sum = 0;
  let n = 0;
  for (const p of summary.points) {
    const v = m.value(p);
    if (v != null) {
      sum += v * p.calls;
      n += p.calls;
    }
  }
  return n ? sum / n : null;
}

function useDates(summary: RangeSummary, count: number, width: number) {
  const f = useFormat();
  const label = (ymd: string) =>
    summary.bucket === 'month'
      ? count > 12 || ymd.slice(5, 7) === '01'
        ? f.monthYear(ymd)
        : f.monthLabel(ymd)
      : f.dayLabel(ymd);
  const every = Math.ceil(count / Math.max(2, Math.floor(width / LABEL_WIDTH)));
  // Always label the latest, then every few back from it.
  return { label, shown: (i: number) => (count - 1 - i) % every === 0 };
}

/**
 * One measure over a chosen stretch: one bar per day, week or month (by the length of the
 * range), fitted to the width with no sideways scrolling, and a dashed line at the average
 * for the stretch. Amber bars are well off that average in the worrying direction; the
 * icons mark a bar with a call that raised an alert or missed medicines.
 */
export function MeasureChart({ summary, measure }: { summary: RangeSummary; measure: MeasureKey }) {
  const t = useT();
  const m = byKey(measure);
  const [width, setWidth] = useState(0);
  const bars = summary.points.filter((p) => m.value(p) != null);
  const values = bars.map((p) => m.value(p)!);
  const dates = useDates(summary, bars.length, width);
  if (!bars.length) return <Small>{t.timeline.noData}</Small>;

  const average = averageOf(m, summary);
  const top = m.top(values);
  const height = (v: number) => Math.max(6, (v / top) * BAR_MAX);
  const isOff = (v: number) => average != null && m.off(v, average);
  const anyOff = values.some(isOff);
  const anyFlag = bars.some((p) => p.status === 'amber' || p.status === 'red');
  const anyMeds = measure !== 'meds' && bars.some((p) => p.meds_missed > 0);
  const name = t.timeline.measures[measure];
  const spoken = bars
    .map((p, i) => t.timeline.point(dates.label(p.start), name, m.show(values[i])))
    .join(', ');

  return (
    <View accessible accessibilityLabel={t.timeline.a11y(name, spoken)} style={{ gap: space.sm }}>
      <View style={styles.plot} onLayout={(e) => setWidth(e.nativeEvent.layout.width - 64)}>
        {average != null && bars.length > 1 ? (
          <View style={[styles.usual, { bottom: height(average) + DATE_ROW }]} pointerEvents="none">
            <Text style={styles.usualText}>{t.timeline.average(m.show(average))}</Text>
          </View>
        ) : null}
        {bars.map((p, i) => {
          const v = values[i];
          const flagged = p.status === 'amber' || p.status === 'red';
          return (
            <View key={p.start} style={styles.col}>
              {flagged && p.status ? (
                <Icon name={status[p.status].icon} size={14} color={status[p.status].fg} />
              ) : null}
              {anyMeds && p.meds_missed ? (
                <Icon name="medkit-outline" size={13} color={status.amber.fg} />
              ) : null}
              {bars.length <= 31 ? <Text style={styles.value}>{m.show(v)}</Text> : null}
              <View
                style={[
                  styles.bar,
                  { height: height(v), backgroundColor: isOff(v) ? status.amber.border : CALM },
                ]}
              />
              {/* The label may be wider than its bar, so it hangs centred below it. */}
              <View style={styles.dateRow}>
                {dates.shown(i) ? (
                  <Text style={styles.date} numberOfLines={1}>
                    {dates.label(p.start)}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
      <Small>
        {[
          t.timeline.legend[measure](t.timeline.per[summary.bucket]),
          anyOff
            ? measure === 'meds'
              ? t.timeline.legendMissed
              : m.highIsWorse
                ? t.timeline.legendHigh
                : t.timeline.legendLow
            : null,
          anyFlag ? t.timeline.legendAlert : null,
          anyMeds ? t.timeline.legendMeds : null,
        ]
          .filter(Boolean)
          .join(' ')}
      </Small>
    </View>
  );
}

/**
 * Every measure at once, one small row each on the same dates, so patterns line up: a
 * bad night's sleep under a low mood, slower speech in the same week. Each row opens its
 * own larger chart.
 */
export function AllMeasures({
  summary,
  measures,
  onPick,
}: {
  summary: RangeSummary;
  measures: MeasureKey[];
  onPick: (key: MeasureKey) => void;
}) {
  const t = useT();
  const [width, setWidth] = useState(0);
  const points = summary.points.filter((p) => p.calls > 0);
  const dates = useDates(summary, points.length, width);

  return (
    <View style={{ gap: space.md }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {measures.map((key) => {
        const m = byKey(key);
        const values = points.map((p) => m.value(p));
        const known = values.filter((v): v is number => v != null);
        const average = averageOf(m, summary);
        const top = m.top(known);
        const name = t.timeline.measures[key];
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`${name}. ${
              average != null ? t.timeline.average(m.show(average)) : ''
            }. ${t.timeline.open}`}
            onPress={() => onPick(key)}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
              styles.row,
              (hovered || pressed) && { backgroundColor: color.bg },
            ]}>
            <View style={styles.rowHead}>
              <Icon name={m.icon} size={16} color={color.textMuted} />
              <Text style={styles.rowName}>{name}</Text>
              {average != null ? (
                <Text style={styles.rowAvg}>{t.timeline.average(m.show(average))}</Text>
              ) : null}
              <Icon name="chevron-forward" size={16} color={color.textMuted} />
            </View>
            <View style={styles.rowBars}>
              {values.map((v, i) => (
                <View key={points[i].start} style={styles.col}>
                  {v == null ? (
                    <View style={styles.gap} />
                  ) : (
                    <View
                      style={[
                        styles.bar,
                        {
                          height: Math.max(4, (v / top) * BAR_SMALL),
                          backgroundColor:
                            average != null && m.off(v, average) ? status.amber.border : CALM,
                        },
                      ]}
                    />
                  )}
                </View>
              ))}
            </View>
          </Pressable>
        );
      })}
      <View style={[styles.rowBars, styles.allDates]}>
        {points.map((p, i) => (
          <View key={p.start} style={[styles.col, styles.dateRow]}>
            {dates.shown(i) ? (
              <Text style={styles.date} numberOfLines={1}>
                {dates.label(p.start)}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      <Small>{t.timeline.legendAll(t.timeline.per[summary.bucket])}</Small>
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
    paddingRight: 64, // room for the average label, clear of the bars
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
  usualText: {
    fontSize: 11,
    color: color.textMuted,
    marginTop: -16,
    backgroundColor: color.surface,
    paddingHorizontal: 4,
  },
  col: { flex: 1, maxWidth: 48, minWidth: 0, alignItems: 'center', gap: 4 },
  bar: { width: '70%', maxWidth: 30, borderRadius: 6 },
  gap: { width: 4, height: 4, borderRadius: 2, backgroundColor: color.border },
  // A surface-coloured halo keeps the number readable where the average line crosses it.
  value: {
    fontSize: 13,
    color: color.textMuted,
    backgroundColor: color.surface,
    paddingHorizontal: 2,
    zIndex: 1,
  },
  dateRow: { alignSelf: 'stretch', height: DATE_ROW - 4 },
  date: {
    position: 'absolute',
    left: '50%',
    width: LABEL_WIDTH,
    maxWidth: LABEL_WIDTH, // react-native-web caps text at its parent's width otherwise
    marginLeft: -LABEL_WIDTH / 2,
    textAlign: 'center',
    fontSize: 11,
    color: color.textMuted,
  },
  row: {
    gap: space.xs,
    paddingVertical: space.xs,
    marginHorizontal: -space.sm,
    paddingHorizontal: space.sm,
    borderRadius: 8,
  },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  rowName: { flex: 1, fontSize: font.small, fontWeight: '600', color: color.text },
  rowAvg: { fontSize: font.small, color: color.textMuted },
  rowBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.xs,
    height: BAR_SMALL,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  allDates: { height: DATE_ROW, borderBottomWidth: 0, marginTop: -space.sm },
});
