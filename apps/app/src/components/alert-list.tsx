import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';

import { Body, Button, Card, ErrorState, Loading, Row, Small, StatusBadge } from '@/components/ui';
import { api, type AlertItem } from '@/lib/api';
import { relativeDay } from '@/lib/format';
import { space, status } from '@/lib/theme';

export function AlertList({ memberId, emptyText }: { memberId?: string; emptyText: string }) {
  const qc = useQueryClient();
  const alerts = useQuery({ queryKey: ['alerts'], queryFn: () => api<AlertItem[]>('/api/alerts') });
  const ack = useMutation({
    mutationFn: (id: number) => api(`/api/alerts/${id}/ack`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alerts'] });
      qc.invalidateQueries({ queryKey: ['members'] });
      qc.invalidateQueries({ queryKey: ['member'] });
    },
  });

  if (alerts.isPending) return <Loading label="Loading alerts…" />;
  if (alerts.isError) return <ErrorState message={alerts.error.message} onRetry={alerts.refetch} />;

  const items = alerts.data.filter((a) => !memberId || a.member_id === memberId);
  if (!items.length) return <Small>{emptyText}</Small>;

  return (
    <View style={{ gap: space.md }}>
      {items.map((a) => (
        <Card
          key={a.id}
          style={!a.acknowledged ? { borderColor: status[a.level].border, borderWidth: 2 } : undefined}>
          <Row>
            <StatusBadge value={a.level} />
            <Small>
              {a.member_name} · {relativeDay(a.created_at)}
            </Small>
          </Row>
          <Body>{a.message}</Body>
          {a.acknowledged ? (
            <Small>✓ Seen</Small>
          ) : (
            <Button
              label="Mark as seen"
              variant="secondary"
              loading={ack.isPending && ack.variables === a.id}
              onPress={() => ack.mutate(a.id)}
            />
          )}
        </Card>
      ))}
    </View>
  );
}
