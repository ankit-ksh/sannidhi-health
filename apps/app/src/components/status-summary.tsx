import { StyleSheet, Text, View } from 'react-native';

import { color, font, Icon, radius, space, status, type Status } from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { MemberSummary } from '@/lib/api';

const ORDER: Status[] = ['red', 'amber', 'green'];

/**
 * The main status at a glance, kept quiet: one plain panel, a number per status, and only a
 * small icon in the status colour. Calm unless something is actually wrong.
 */
export function StatusSummary({ members }: { members: MemberSummary[] }) {
  const t = useT();
  const count = (s: Status) => members.filter((m) => m.status === s).length;
  return (
    <View style={styles.panel}>
      {ORDER.map((s, i) => {
        const n = count(s);
        return (
          <View
            key={s}
            accessible
            accessibilityLabel={`${t.status[s]}: ${n}`}
            style={[styles.cell, i > 0 && styles.divider]}>
            <Text style={[styles.count, n === 0 && styles.zero]}>{n}</Text>
            <View style={styles.label}>
              <Icon name={status[s].icon} size={16} color={n ? status[s].fg : color.textMuted} />
              <Text style={styles.labelText}>{t.status[s]}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexDirection: 'row',
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
    paddingVertical: space.lg,
  },
  cell: { flex: 1, minWidth: 0, paddingHorizontal: space.md, gap: space.xs },
  divider: { borderLeftWidth: 1, borderLeftColor: color.border },
  count: { fontSize: font.hero, fontWeight: '700', color: color.text },
  zero: { color: color.textMuted, fontWeight: '400' },
  label: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  labelText: { flexShrink: 1, fontSize: font.small, color: color.textMuted },
});
