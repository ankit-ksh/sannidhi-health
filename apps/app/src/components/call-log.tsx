import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  CellText,
  color,
  DataTable,
  Dialog,
  ErrorState,
  FilterMenu,
  font,
  Icon,
  type IconName,
  ListToolbar,
  radius,
  SearchField,
  Small,
  space,
  StatusBadge,
  type TableColumn,
} from '@sannidhi/ui';
import { useTalk } from '@/components/talk';
import { useT } from '@/i18n';
import type { CallLogItem, Contact } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useCallLog, useContacts } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { useListState } from '@/lib/use-list';

/**
 * Your call log as a table: only the calls you were on, newest first. Search by who (or
 * what was said); filter by direction and result, and for members by Sannidhi or people.
 * Each row says who, which way (↗ you called, ↙ they called, red when missed), when and
 * how long, with a button to call back. A member's calls with Sannidhi open their summary.
 */
export function CallLog() {
  const t = useT();
  const { user } = useSession();
  const member = user?.role === 'member';
  const { relativeDay } = useFormat();
  const list = useListState({
    size: 10,
    filters: { direction: null, result: null, kind: null },
  });
  const log = useCallLog(list.params);
  const contacts = useContacts().data ?? [];
  const { call } = useTalk();
  const [opened, setOpened] = useState<CallLogItem | null>(null);

  const canCall = (item: CallLogItem) =>
    !!item.other_id && contacts.some((c) => c.user_id === item.other_id);
  const callBack = (item: CallLogItem) => {
    const who = contacts.find((c) => c.user_id === item.other_id);
    if (who) call(who);
  };
  // The row's action: call them back, or (a member's Sannidhi check-in) read how it went.
  const action = (item: CallLogItem) =>
    item.kind === 'sannidhi' && item.outcome === 'answered' ? (
      <RowButton
        icon="document-text-outline"
        label={t.talk.openSummary}
        onPress={() => setOpened(item)}
      />
    ) : canCall(item) ? (
      <RowButton
        icon="call-outline"
        label={t.talk.callName(item.other_name)}
        onPress={() => callBack(item)}
      />
    ) : null;

  const columns: TableColumn<CallLogItem>[] = [
    { id: 'who', header: t.talk.who, flex: 2.2, cell: (i) => <Who item={i} /> },
    { id: 'what', header: t.talk.what, flex: 1.6, cell: (i) => <What item={i} /> },
    {
      id: 'when',
      header: t.tables.when,
      flex: 1.3,
      cell: (i) => <CellText muted>{relativeDay(i.at)}</CellText>,
    },
    {
      id: 'length',
      header: t.talk.length,
      flex: 0.8,
      cell: (i) => <CellText muted>{i.duration_s ? t.talk.duration(i.duration_s) : '–'}</CellText>,
    },
    // Only members have Sannidhi check-ins in their log, so only they get this column.
    ...(member
      ? [
          {
            id: 'status',
            header: t.tables.status,
            flex: 1.2,
            cell: (i: CallLogItem) =>
              i.check_in_status ? <StatusBadge value={i.check_in_status} /> : null,
          },
        ]
      : []),
    { id: 'back', header: '', flex: 0.5, align: 'right', cell: action },
  ];

  const data = log.data;
  return (
    <View style={{ gap: space.md }}>
      <ListToolbar>
        <SearchField value={list.search} onChange={list.setSearch} placeholder={t.talk.searchLog} />
        <FilterMenu
          groups={[
            {
              id: 'direction',
              label: t.calls.directionFilter,
              value: list.filters.direction,
              onChange: (v) => list.setFilter('direction', v),
              options: [
                { value: 'incoming', label: t.calls.incoming },
                { value: 'outgoing', label: t.calls.outgoing },
              ],
            },
            {
              id: 'result',
              label: t.talk.resultFilter,
              value: list.filters.result,
              onChange: (v) => list.setFilter('result', v),
              options: [
                { value: 'answered', label: t.talk.result.answered },
                { value: 'missed', label: t.talk.result.missed },
                { value: 'phone', label: t.talk.result.phone },
              ],
            },
            ...(member
              ? [
                  {
                    id: 'kind',
                    label: t.talk.kindFilter,
                    value: list.filters.kind,
                    onChange: (v: string | null) => list.setFilter('kind', v),
                    options: [
                      { value: 'sannidhi', label: t.calls.sannidhi },
                      { value: 'person', label: t.talk.people },
                    ],
                  },
                ]
              : []),
          ]}
        />
      </ListToolbar>
      {log.isError ? (
        <ErrorState onRetry={() => void log.refetch()} />
      ) : (
        <DataTable
          rows={data?.items ?? []}
          total={data?.total ?? 0}
          page={list.page}
          size={list.size}
          onPage={list.setPage}
          columns={columns}
          rowId={(i) => `${i.kind}-${i.id}`}
          busy={log.isFetching}
          emptyText={t.talk.noCalls}
          compact={(i) => (
            // A phone's call log: avatar, the name, and one line with the arrow and when.
            <View style={styles.compact}>
              <Avatar item={i} large />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Name item={i} />
                <What item={i} when={relativeDay(i.at)} />
              </View>
              {action(i)}
            </View>
          )}
        />
      )}
      {opened ? <SannidhiCall item={opened} onClose={() => setOpened(null)} /> : null}
    </View>
  );
}

/** Who the call was with: an initial (or Sannidhi's mark), the name and how they relate. */
function Who({ item }: { item: CallLogItem }) {
  return (
    <View style={styles.who}>
      <Avatar item={item} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Name item={item} />
        {item.other_relation ? (
          <Text style={styles.relation} numberOfLines={1}>
            {item.other_relation}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Avatar({ item, large }: { item: CallLogItem; large?: boolean }) {
  const sannidhi = item.kind === 'sannidhi';
  return (
    <View style={[styles.avatar, large && styles.avatarLarge, sannidhi && styles.avatarSannidhi]}>
      {sannidhi ? (
        <Icon name="chatbubble-ellipses" size={large ? 22 : 16} color={color.primaryText} />
      ) : (
        <Text style={large ? styles.initialLarge : styles.initial}>
          {item.other_name.charAt(0)}
        </Text>
      )}
    </View>
  );
}

/** The name, red for a call you missed. */
function Name({ item }: { item: CallLogItem }) {
  const missed = item.outcome === 'missed' || item.outcome === 'declined';
  return (
    <Text
      style={[styles.name, missed && item.direction === 'incoming' && { color: color.danger }]}
      numberOfLines={1}>
      {item.other_name}
    </Text>
  );
}

/** Which way and how it went: an arrow (red when missed) and a word, e.g. "No answer". */
function What({ item, when }: { item: CallLogItem; when?: string }) {
  const t = useT();
  const missed = item.outcome === 'missed' || item.outcome === 'declined';
  const incoming = item.direction === 'incoming';
  // The phone row already shows the way by its arrow: name the outcome only when it matters.
  const text = [
    when && item.outcome === 'answered' ? null : t.talk.outcome[item.outcome](incoming),
    // "Called on phone" already says how.
    item.channel === 'phone' && item.outcome !== 'dialed' ? t.talk.onPhone : null,
    when,
    when && item.duration_s ? t.talk.duration(item.duration_s) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.what}>
      <View style={styles.arrow}>
        <Icon
          name={incoming ? 'arrow-back' : 'arrow-forward'}
          size={14}
          color={missed ? color.danger : incoming ? color.primary : color.textMuted}
        />
      </View>
      <Text style={styles.whatText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

function RowButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.callBtn,
        (hovered || pressed) && { backgroundColor: color.primarySoft },
      ]}>
      <Icon name={icon} size={20} color={color.primary} />
    </Pressable>
  );
}

/** A check-in with Sannidhi, from the member's own log: how it went. */
function SannidhiCall({ item, onClose }: { item: CallLogItem; onClose: () => void }) {
  const t = useT();
  const { relativeDay } = useFormat();
  return (
    <Dialog visible title={`${t.calls.sannidhi} · ${relativeDay(item.at)}`} onClose={onClose}>
      {item.check_in_status ? <StatusBadge value={item.check_in_status} size="lg" /> : null}
      {item.summary ? <Text style={styles.summary}>{item.summary}</Text> : null}
    </Dialog>
  );
}

/** Pick someone to call: the people around the same member, with how they are reached. */
export function NewCall({ onClose }: { onClose: () => void }) {
  const t = useT();
  const contacts = useContacts();
  const { call, inApp } = useTalk();
  const pick = (c: Contact) => {
    onClose();
    call(c);
  };
  return (
    <Dialog visible title={t.talk.newCall} onClose={onClose}>
      {!inApp ? <Small>{t.talk.phoneOnlyHere}</Small> : null}
      <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: space.xs }}>
        {(contacts.data ?? []).map((c) => (
          <Pressable
            key={c.user_id}
            accessibilityRole="button"
            accessibilityLabel={t.talk.callName(c.name)}
            onPress={() => pick(c)}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
              styles.contact,
              (hovered || pressed) && { backgroundColor: color.bg },
            ]}>
            <View style={[styles.avatar, styles.avatarLarge]}>
              <Text style={styles.initialLarge}>{c.name.charAt(0)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={1}>
                {c.name}
              </Text>
              <Text style={styles.whatText} numberOfLines={1}>
                {c.relation === 'Member' || c.relation === 'Care Lead'
                  ? t.talk.relation[c.relation === 'Member' ? 'member' : 'lead'](c.about)
                  : `${c.relation} · ${c.about}`}
              </Text>
            </View>
            <Icon
              name={c.reach_by === 'phone' || !inApp ? 'phone-portrait-outline' : 'call-outline'}
              size={20}
              color={color.primary}
            />
          </Pressable>
        ))}
        {contacts.data && !contacts.data.length ? <Small>{t.talk.noContacts}</Small> : null}
      </ScrollView>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  compact: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minWidth: 0 },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primarySoft,
  },
  avatarLarge: { width: 44, height: 44, borderRadius: 22 },
  avatarSannidhi: { backgroundColor: color.primary },
  initial: { fontSize: font.small, fontWeight: '700', color: color.primary },
  initialLarge: { fontSize: font.large, fontWeight: '700', color: color.primary },
  name: { fontSize: font.body, fontWeight: '700', color: color.text },
  relation: { fontSize: font.small, color: color.textMuted },
  what: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  arrow: { transform: [{ rotate: '-45deg' }] },
  whatText: { flex: 1, minWidth: 0, fontSize: font.small, color: color.textMuted },
  callBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.sm,
    borderRadius: radius.md,
  },
  summary: { fontSize: font.body, lineHeight: 26, color: color.text },
});
