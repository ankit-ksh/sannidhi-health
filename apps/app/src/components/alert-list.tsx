import { View } from 'react-native';

import {
  Body,
  Button,
  Card,
  Row,
  Small,
  space,
  status,
  StatusBadge,
} from '@sannidhi/ui';
import { QueryView } from '@/components/query-view';
import { relativeDay } from '@/lib/format';
import { useAcknowledgeAlert, useAlerts } from '@/lib/queries';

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
  const alerts = useAlerts();
  const ack = useAcknowledgeAlert();
  return (
    <QueryView query={alerts} loadingLabel="Loading alerts…">
      {(data) => {
        const items = data
          .filter((a) => !memberId || a.member_id === memberId)
          .slice(0, limit ?? data.length);
        if (!items.length) return <Small>{emptyText}</Small>;
        return (
          <View style={{ gap: space.md }}>
            {items.map((a) => (
              <Card
                key={a.id}
                style={
                  !a.acknowledged
                    ? { borderColor: status[a.level].border, borderWidth: 2 }
                    : undefined
                }>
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
      }}
    </QueryView>
  );
}
