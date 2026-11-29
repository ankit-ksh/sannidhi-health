import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { color, Icon, Small, space, status } from '@sannidhi/ui';
import type { RangeSummary } from '@/lib/api';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';

const BAR_MAX = 120;
const CALM = '#A9CDBE';
const DATE_ROW = 22;
const LABEL_WIDTH = 60; // room one date label needs

/**
 * Mood over a chosen stretch: one bar per day, week or month (by the length of the
 * range), fitted to the width with no sideways scrolling, and a dashed line at their
 * average for the stretch. Amber bars are well below that average; the icon marks a bar
 * with a call that raised an alert, so colours and numbers always agree.
 */
export function MoodChart({ summary }: { summary: RangeSummary }) {
  const t = useT();
  const f = useFormat();
  const [width, setWidth] = useState(0);
  const bars = summary.points.filter((p) => p.mood != null);
  if (!bars.length) return <Small>{t.timeline.noMood}</Small>;

  const label = (ymd: string) =>
    summary.bucket === 'month'
      ? bars.length > 12 || ymd.slice(5, 7) === '01'
        ? f.monthYear(ymd)
        : f.monthLabel(ymd)
      : f.dayLabel(ymd);
  const fits = Math.max(2, Math.floor(width / LABEL_WIDTH));
  const every = Math.ceil(bars.length / fits);
  const average = summary.stats.mood;
  const height = (mood: number) => Math.max(6, (mood / 10) * BAR_MAX);
  const isLow = (mood: number | null) => average != null && (mood ?? 0) <= average - 2;
  const anyLow = bars.some((p) => isLow(p.mood));
  const anyFlag = bars.some((p) => p.status === 'amber' || p.status === 'red');
  const anyMeds = bars.some((p) => p.meds_missed > 0);
  const spoken = bars.map((p) => t.timeline.point(label(p.start), p.mood ?? 0)).join(', ');

  return (
    <View accessible accessibilityLabel={t.timeline.a11y(spoken)} style={{ gap: space.sm }}>
      <View style={styles.plot} onLayout={(e) => setWidth(e.nativeEvent.layout.width - 64)}>
        {average != null && bars.length > 1 ? (
          <View style={[styles.usual, { bottom: height(average) + DATE_ROW }]} pointerEvents="none">
            <Text style={styles.usualText}>{t.timeline.average(average.toFixed(1))}</Text>
          </View>
        ) : null}
        {bars.map((p, i) => {
          const mood = p.mood ?? 0;
          const low = isLow(mood);
          const flagged = p.status === 'amber' || p.status === 'red';
          const showLabel = (bars.length - 1 - i) % every === 0; // always label the latest
          return (
            <View key={p.start} style={styles.col}>
              {flagged && p.status ? (
                <Icon name={status[p.status].icon} size={14} color={status[p.status].fg} />
              ) : null}
              {p.meds_missed ? (
                <Icon name="medkit-outline" size={13} color={status.amber.fg} />
              ) : null}
              {bars.length <= 31 ? <Text style={styles.value}>{Math.round(mood)}</Text> : null}
              <View
                style={[
                  styles.bar,
                  {
                    height: height(mood),
                    backgroundColor: low ? status.amber.border : CALM,
                  },
                ]}
              />
              {/* The label may be wider than its bar, so it hangs centred below it. */}
              <View style={styles.dateRow}>
                {showLabel ? (
                  <Text style={styles.date} numberOfLines={1}>
                    {label(p.start)}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
      <Small>
        {[
          t.timeline.legend(t.timeline.per[summary.bucket]),
          anyLow ? t.timeline.legendLow : null,
          anyFlag ? t.timeline.legendAlert : null,
          anyMeds ? t.timeline.legendMeds : null,
        ]
          .filter(Boolean)
          .join(' ')}
      </Small>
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
});
