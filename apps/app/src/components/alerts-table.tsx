import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import {
  CellText,
  color,
  DataTable,
  ErrorState,
  FilterChips,
  font,
  ListToolbar,
  SearchField,
  Small,
  space,
  StatusBadge,
  type TableColumn,
} from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { AlertItem } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useAcknowledgeAlert, useAlerts } from '@/lib/queries';
import { useListState } from '@/lib/use-list';

/** A quiet "New" marker: a dot and the word. */
export function NewMark() {
  const t = useT();
  return (
    <View style={styles.newMark}>
      <View style={styles.dot} />
      <Text style={styles.newText}>{t.alerts.isNew}</Text>
    </View>
  );
}

/**
 * Alerts as a searchable, filterable, paged table. Opening one marks it seen and goes to
 * the member (unless the table is already about one member).
 */
export function AlertsTable({ memberId }: { memberId?: string }) {
  const t = useT();
  const { relativeDay } = useFormat();
  const list = useListState({ size: 10, filters: { level: null, state: null } });
  const alerts = useAlerts({ ...list.params, member_id: memberId });
  const ack = useAcknowledgeAlert();
  const open = (a: AlertItem) => {
    if (!a.acknowledged) ack.mutate(a.id);
    if (!memberId) router.push({ pathname: '/member/[id]', params: { id: a.member_id } });
  };
  const first = (a: AlertItem) => a.message.split('; ')[0];

  const columns: TableColumn<AlertItem>[] = [
    { id: 'level', header: t.tables.status, flex: 1.4, cell: (a) => <StatusBadge value={a.level} /> },
    ...(memberId
      ? []
      : [{ id: 'member', header: t.tables.member, flex: 1.1, cell: (a: AlertItem) => <CellText strong>{a.member_name}</CellText> }]),
    { id: 'reason', header: t.tables.reason, flex: 3, cell: (a) => <CellText>{first(a)}</CellText> },
    { id: 'when', header: t.tables.when, flex: 1.2, cell: (a) => <CellText muted>{relativeDay(a.created_at)}</CellText> },
    {
      id: 'state',
      header: t.tables.seenOrNew,
      flex: 0.8,
      align: 'right',
      cell: (a) => (a.acknowledged ? <CellText muted>{t.alerts.seen}</CellText> : <NewMark />),
    },
  ];

  const data = alerts.data;
  return (
    <View style={{ gap: space.md }}>
      <ListToolbar>
        {memberId ? null : (
          <SearchField value={list.search} onChange={list.setSearch} placeholder={t.tables.searchAlerts} />
        )}
        <View style={styles.filters}>
          <FilterChips
            showLabel
            label={t.tables.statusFilter}
            value={list.filters.level}
            onChange={(v) => list.setFilter('level', v)}
            options={(['red', 'amber'] as const).map((s) => ({ value: s, label: t.status[s] }))}
          />
          <FilterChips
            showLabel
            label={t.tables.stateFilter}
            value={list.filters.state}
            onChange={(v) => list.setFilter('state', v)}
            options={[
              { value: 'new', label: t.alerts.isNew },
              { value: 'seen', label: t.alerts.seen },
            ]}
          />
        </View>
      </ListToolbar>
      {alerts.isError ? (
        <ErrorState onRetry={() => void alerts.refetch()} />
      ) : (
        <DataTable
          rows={data?.items ?? []}
          total={data?.total ?? 0}
          page={list.page}
          size={list.size}
          onPage={list.setPage}
          columns={columns}
          rowId={(a) => String(a.id)}
          onRowPress={open}
          busy={alerts.isFetching}
          emptyText={memberId ? t.alerts.noneForMember : t.alerts.none}
          compact={(a) => (
            <>
              <View style={styles.compactTop}>
                <StatusBadge value={a.level} />
                {a.acknowledged ? <Small>{t.alerts.seen}</Small> : <NewMark />}
              </View>
              <Text style={styles.reason} numberOfLines={2}>
                {first(a)}
              </Text>
              <Small>
                {memberId ? '' : `${a.member_name} · `}
                {relativeDay(a.created_at)}
              </Small>
            </>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, rowGap: space.xs },
  compactTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reason: { fontSize: font.body, color: color.text },
  newMark: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.primary },
  newText: { fontSize: font.small, fontWeight: '700', color: color.primary },
});
