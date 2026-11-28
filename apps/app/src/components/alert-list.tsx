import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, color, font, Icon, radius, Small, space, StatusBadge } from '@sannidhi/ui';
import { QueryView } from '@/components/query-view';
import { useT } from '@/i18n';
import type { AlertItem } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useAcknowledgeAlert, useAlerts } from '@/lib/queries';

/**
 * Alerts as cards. Opening one marks it seen and goes to that member
 * (on the member's own page it is marked seen in place).
 */
export function AlertList({
  memberId,
  emptyText,
  limit,
}: {
  memberId?: string;
  emptyText: string;
  /** Show only the newest few (e.g. on a home page). */
  limit?: number;
}) {
  const t = useT();
  const alerts = useAlerts();
  return (
    <QueryView query={alerts} loadingLabel={t.alerts.loading}>
      {(data) => {
        const items = data
          .filter((a) => !memberId || a.member_id === memberId)
          .slice(0, limit ?? data.length);
        if (!items.length) return <Small>{emptyText}</Small>;
        return (
          <View style={{ gap: space.md }}>
            {items.map((a) => (
              <AlertCard key={a.id} alert={a} navigate={!memberId} brief={!!limit} />
            ))}
          </View>
        );
      }}
    </QueryView>
  );
}

function AlertCard({
  alert: a,
  navigate,
  brief,
}: {
  alert: AlertItem;
  navigate: boolean;
  brief: boolean;
}) {
  const lines = a.message.split('; ');
  const t = useT();
  const { relativeDay } = useFormat();
  const ack = useAcknowledgeAlert();
  const open = () => {
    if (!a.acknowledged) ack.mutate(a.id);
    if (navigate) router.push({ pathname: '/member/[id]', params: { id: a.member_id } });
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.alerts.openA11y(a.member_name)}
      onPress={open}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.card,
        (pressed || hovered) && { backgroundColor: color.bg },
      ]}>
      <View style={{ gap: space.xs }}>
        <View style={styles.top}>
          <StatusBadge value={a.level} />
          <View style={styles.right}>
            {a.acknowledged ? (
              <Small>{t.alerts.seen}</Small>
            ) : (
              <View style={styles.newMark}>
                <View style={styles.dot} />
                <Text style={styles.newText}>{t.alerts.isNew}</Text>
              </View>
            )}
            {navigate ? <Icon name="chevron-forward" size={18} color={color.textMuted} /> : null}
          </View>
        </View>
        <Small>
          {a.member_name} · {relativeDay(a.created_at)}
        </Small>
      </View>
      {/* Reasons arrive joined with "; ". In a short list show the first; the rest is a tap away. */}
      <View style={{ gap: space.xs }}>
        {(brief ? lines.slice(0, 1) : lines).map((line) => (
          <Body key={line}>{line}</Body>
        ))}
        {brief && lines.length > 1 ? <Small>{t.member.moreReasons(lines.length - 1)}</Small> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
    padding: space.lg,
    gap: space.md,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  right: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  newMark: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.primary },
  newText: { fontSize: font.small, fontWeight: '700', color: color.primary },
});
