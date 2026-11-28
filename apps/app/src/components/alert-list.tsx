import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, color, Icon, radius, Row, Small, space, status, StatusBadge } from '@sannidhi/ui';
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
              <AlertCard key={a.id} alert={a} navigate={!memberId} />
            ))}
          </View>
        );
      }}
    </QueryView>
  );
}

function AlertCard({ alert: a, navigate }: { alert: AlertItem; navigate: boolean }) {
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
        !a.acknowledged && { borderColor: status[a.level].border, borderWidth: 2 },
        (pressed || hovered) && { backgroundColor: color.bg },
      ]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row>
          <StatusBadge value={a.level} />
          <Small>
            {a.member_name} · {relativeDay(a.created_at)}
          </Small>
        </Row>
        <View style={styles.right}>
          {a.acknowledged ? (
            <Small>{t.alerts.seen}</Small>
          ) : (
            <Text style={styles.newTag}>{t.alerts.isNew}</Text>
          )}
          {navigate ? <Icon name="chevron-forward" size={18} color={color.textMuted} /> : null}
        </View>
      </Row>
      <Body>{a.message}</Body>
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
  right: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  newTag: {
    fontSize: 13,
    fontWeight: '800',
    color: color.primaryText,
    backgroundColor: color.primary,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
});
