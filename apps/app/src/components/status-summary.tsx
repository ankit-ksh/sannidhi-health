import { StyleSheet, Text, View } from 'react-native';

import { color, font, Icon, radius, space, status, type Status, usePhoneFrame } from '@sannidhi/ui';
import { useT } from '@/i18n';

const ORDER: Status[] = ['red', 'amber', 'green'];

/**
 * The main status at a glance, kept quiet: one plain panel, a number per status, and only a
 * small icon in the status colour. Calm unless something is actually wrong.
 */
export function StatusSummary({ counts }: { counts: Record<Status, number> }) {
  const t = useT();
  const count = (s: Status) => counts[s];
  // Phones: a white panel like the sections below it.
  const phone = !!usePhoneFrame();
  return (
    <View style={[styles.panel, phone && styles.phonePanel]}>
      {ORDER.map((s, i) => {
        const n = count(s);
        return (
          <View
            key={s}
            accessible
            accessibilityLabel={`${t.status[s]}: ${n}`}
            style={[styles.cell, i > 0 && styles.divider]}>
            {/* Icon beside the number, so the label below gets the cell's full width. */}
            <View style={styles.top}>
              <Text style={[styles.count, n === 0 && styles.zero]}>{n}</Text>
              <Icon name={status[s].icon} size={18} color={n ? status[s].fg : color.textMuted} />
            </View>
            <Text style={styles.labelText}>{t.status[s]}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Three numbers across the page, between two rules.
  panel: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.border,
    paddingVertical: space.lg,
  },
  phonePanel: {
    borderTopWidth: 0,
    borderBottomWidth: 0,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
  },
  cell: { flex: 1, minWidth: 0, paddingHorizontal: space.lg, gap: space.xs },
  divider: { borderLeftWidth: 1, borderLeftColor: color.border },
  count: { fontSize: font.hero, fontWeight: '700', color: color.text },
  zero: { color: color.textMuted, fontWeight: '400' },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  labelText: { fontSize: font.small, color: color.textMuted },
});
