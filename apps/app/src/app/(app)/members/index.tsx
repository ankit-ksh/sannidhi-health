import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import {
  CellText,
  color,
  DataTable,
  ErrorState,
  FilterMenu,
  font,
  ListToolbar,
  Page,
  SearchField,
  Small,
  space,
  StatusBadge,
  type TableColumn,
} from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { MemberSummary } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useMembers } from '@/lib/queries';
import { useListState } from '@/lib/use-list';

const DEFAULT_SORT = { id: 'attention', desc: false };

/**
 * Everyone in the Care Lead's care: search, filter by status, sort, page. The server does
 * the work, so this stays fast however many members there are.
 */
export default function MembersPage() {
  const t = useT();
  const { relativeDay } = useFormat();
  const list = useListState({ size: 10, filters: { status: null }, sort: DEFAULT_SORT });
  const members = useMembers(list.params);
  const open = (m: MemberSummary) =>
    router.push({ pathname: '/member/[id]', params: { id: m.id } });

  const columns: TableColumn<MemberSummary>[] = [
    {
      id: 'name',
      header: t.tables.name,
      sortable: true,
      flex: 2.4,
      cell: (m) => (
        <View style={{ minWidth: 0 }}>
          <CellText strong>{m.name}</CellText>
          <CellText muted>{[m.age, m.city, m.condition].filter(Boolean).join(' · ')}</CellText>
        </View>
      ),
    },
    {
      id: 'attention',
      header: t.tables.status,
      sortable: true,
      flex: 1.4,
      cell: (m) => <StatusBadge value={m.status} />,
    },
    {
      id: 'last_call',
      header: t.tables.lastCall,
      sortable: true,
      flex: 1.3,
      cell: (m) => <CellText muted>{m.last_call_at ? relativeDay(m.last_call_at) : '—'}</CellText>,
    },
    {
      id: 'next_call',
      header: t.tables.nextCall,
      flex: 1.3,
      cell: (m) => <CellText muted>{m.next_call ? relativeDay(m.next_call) : '—'}</CellText>,
    },
    {
      id: 'alerts',
      header: t.tables.openAlerts,
      sortable: true,
      align: 'right',
      flex: 0.9,
      cell: (m) =>
        m.open_alerts ? (
          <Text style={styles.count}>{m.open_alerts}</Text>
        ) : (
          <CellText muted>—</CellText>
        ),
    },
  ];

  const data = members.data;
  return (
    <Page title={t.lead.title} subtitle={data ? t.tables.membersSubtitle(data.total) : undefined}>
      <View style={{ gap: space.md }}>
        <ListToolbar>
          <SearchField
            value={list.search}
            onChange={list.setSearch}
            placeholder={t.tables.searchMembers}
          />
          <FilterMenu
            groups={[
              {
                id: 'status',
                label: t.tables.statusFilter,
                value: list.filters.status,
                onChange: (v) => list.setFilter('status', v),
                options: (['red', 'amber', 'green'] as const).map((s) => ({
                  value: s,
                  label: t.status[s],
                })),
              },
            ]}
          />
        </ListToolbar>
        {members.isError ? (
          <ErrorState onRetry={() => void members.refetch()} />
        ) : (
          <DataTable
            rows={data?.items ?? []}
            total={data?.total ?? 0}
            page={list.page}
            size={list.size}
            onPage={list.setPage}
            columns={columns}
            rowId={(m) => m.id}
            onRowPress={open}
            sort={list.sort}
            onSort={(s) => list.setSort(s ?? DEFAULT_SORT)}
            busy={members.isFetching}
            compact={(m) => (
              // Like a contact list: their initial and name, what they live with, status and last call.
              <View style={styles.compact}>
                <View style={styles.avatar}>
                  <Text style={styles.initial}>{m.name.charAt(0)}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {m.name}
                  </Text>
                  <Small numberOfLines={1}>
                    {[m.age, m.city, m.condition].filter(Boolean).join(' · ')}
                  </Small>
                  <View style={styles.compactTop}>
                    <StatusBadge value={m.status} />
                    {m.last_call_at ? (
                      <Small numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>
                        {relativeDay(m.last_call_at)}
                      </Small>
                    ) : null}
                  </View>
                </View>
              </View>
            )}
          />
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  compact: { flexDirection: 'row', alignItems: 'center', gap: space.md, flex: 1, minWidth: 0 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primarySoft,
  },
  initial: { fontSize: font.large, fontWeight: '700', color: color.primary },
  compactTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { flex: 1, minWidth: 0, fontSize: font.body, fontWeight: '700', color: color.text },
  count: { fontSize: font.body, fontWeight: '700', color: color.primary },
});
