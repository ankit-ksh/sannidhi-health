import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  color,
  ErrorState,
  FilterMenu,
  font,
  Icon,
  ListToolbar,
  Pager,
  radius,
  SearchField,
  Small,
  space,
  SplitView,
  status,
  StatusBadge,
} from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { CallItem } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useCalls, useChats, useSendMessage } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { useListState } from '@/lib/use-list';

/**
 * Calls like a mail inbox: search and page through the list on the left, read the open
 * call on the right (summary, what we heard, the conversation). Phones show the list,
 * then the open call on its own with a way back.
 *
 * With `memberId`: that member's calls. Without: the Calls tab, every call this person
 * can see, each row naming the member (unless it is the member's own log).
 */
export function CallsInbox({ memberId }: { memberId?: string }) {
  const t = useT();
  const { user } = useSession();
  const showMember = !memberId && user?.role !== 'member';
  const list = useListState({ size: 8, filters: { status: null, direction: null } });
  const calls = useCalls(memberId, list.params);
  const [picked, setPicked] = useState<CallItem | null>(null);
  const items = calls.data?.items ?? [];
  // Wide screens open the newest call straight away; nothing to click to get started.
  const open = picked ?? items[0] ?? null;

  const listPane = (
    <View style={styles.pane}>
      <ListToolbar>
        <SearchField
          value={list.search}
          onChange={list.setSearch}
          placeholder={showMember ? t.calls.search : t.tables.searchCalls}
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
            {
              id: 'direction',
              label: t.calls.directionFilter,
              value: list.filters.direction,
              onChange: (v) => list.setFilter('direction', v),
              options: (['outgoing', 'incoming'] as const).map((d) => ({
                value: d,
                label: t.calls[d],
              })),
            },
          ]}
        />
      </ListToolbar>
      {calls.isError ? (
        <ErrorState onRetry={() => void calls.refetch()} />
      ) : (
        <View style={styles.listBox}>
          <ScrollView style={{ flex: 1 }}>
            {items.map((c, i) => (
              <CallListItem
                key={c.id}
                call={c}
                showMember={showMember}
                first={i === 0}
                selected={open?.id === c.id}
                onPress={() => setPicked(c)}
              />
            ))}
            {!items.length && !calls.isFetching ? (
              <Text style={styles.empty}>{list.search ? t.list.noResults : t.calls.none}</Text>
            ) : null}
          </ScrollView>
          <View style={styles.listFoot}>
            <Pager
              page={list.page}
              size={list.size}
              total={calls.data?.total ?? 0}
              onPage={(p) => {
                list.setPage(p);
                setPicked(null);
              }}
              busy={calls.isFetching}
            />
          </View>
        </View>
      )}
    </View>
  );

  return (
    <SplitView
      open={!!picked}
      list={listPane}
      detail={
        open ? (
          <CallDetail
            call={open}
            showMember={showMember}
            onBack={picked ? () => setPicked(null) : undefined}
          />
        ) : (
          <View style={[styles.detailBox, styles.center]}>
            <Small>{t.tables.pickCall}</Small>
          </View>
        )
      }
    />
  );
}

/** Which way the call went, as a phone's call log shows it: ↗ Sannidhi called, ↙ they rang. */
function Direction({ call, extra }: { call: CallItem; extra?: string }) {
  const t = useT();
  const incoming = call.direction === 'incoming';
  return (
    <View style={styles.direction}>
      <View style={styles.directionArrow}>
        <Icon
          name={incoming ? 'arrow-back' : 'arrow-forward'}
          size={14}
          color={incoming ? color.primary : color.textMuted}
        />
      </View>
      <Text style={styles.itemText} numberOfLines={1}>
        {t.calls[call.direction]}
        {extra ? ` · ${extra}` : ''}
      </Text>
    </View>
  );
}

function CallListItem({
  call,
  showMember,
  first,
  selected,
  onPress,
}: {
  call: CallItem;
  showMember: boolean;
  first: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const { relativeDay } = useFormat();
  const facts = [
    call.mood != null ? t.calls.mood(call.mood) : null,
    call.sleep_hours != null ? t.calls.sleep(call.sleep_hours) : null,
    call.meds_taken != null ? (call.meds_taken ? t.calls.medsTaken : t.calls.medsMissed) : null,
  ].filter(Boolean);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ hovered }: { hovered?: boolean }) => [
        styles.item,
        first && { borderTopWidth: 0 },
        hovered && !selected && { backgroundColor: color.bg },
        selected && styles.itemOn,
      ]}>
      <View style={styles.itemTop}>
        <Text style={styles.itemDate} numberOfLines={1}>
          {showMember ? call.member_name : relativeDay(call.started_at)}
        </Text>
        <CallBadge call={call} />
      </View>
      <Direction call={call} extra={showMember ? relativeDay(call.started_at) : undefined} />
      {facts.length ? (
        <Text style={styles.itemText} numberOfLines={1}>
          {facts.join(' · ')}
        </Text>
      ) : call.summary ? (
        <Text style={styles.itemText} numberOfLines={1}>
          {call.summary}
        </Text>
      ) : null}
    </Pressable>
  );
}

/**
 * A call that raised no alert can still have gone badly (one low call is not yet a
 * pattern under the care plan's rule). Say "worth watching" then, never "doing okay".
 */
function CallBadge({ call }: { call: CallItem }) {
  const t = useT();
  const rough = (call.mood != null && call.mood <= 4) || call.meds_taken === false;
  if (call.status !== 'green' || !rough) return <StatusBadge value={call.status} />;
  return (
    <View accessible accessibilityLabel={t.calls.watch} style={styles.watch}>
      <Icon name="eye-outline" size={17} color={status.amber.fg} />
      <Text style={[styles.watchText, { color: status.amber.fg }]}>{t.calls.watch}</Text>
    </View>
  );
}

/** Post this call into the member's care group (the summary shows only to those allowed). */
function ShareCall({ call, memberId }: { call: CallItem; memberId: string }) {
  const t = useT();
  const group = useChats({ size: 50 }).data?.items.find(
    (c) => c.kind === 'group' && c.member_id === memberId,
  );
  const send = useSendMessage(group?.id ?? null);
  if (!group) return null;
  return send.isSuccess ? (
    <View style={styles.shareRow}>
      <Icon name="checkmark-circle" size={16} color={color.primary} />
      <Small>{t.chat.shared}</Small>
    </View>
  ) : (
    <Pressable
      accessibilityRole="button"
      disabled={send.isPending}
      onPress={() => send.mutate({ call_id: call.id })}
      style={styles.shareRow}>
      <Icon name="share-outline" size={16} color={color.primary} />
      <Text style={styles.shareText}>{t.chat.share}</Text>
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factValue}>{value}</Text>
      <Text style={styles.factLabel}>{label}</Text>
    </View>
  );
}

/** One call, read like a message: what it found, then the conversation as a chat. */
function CallDetail({
  call,
  showMember,
  onBack,
}: {
  call: CallItem;
  showMember: boolean;
  onBack?: () => void;
}) {
  const t = useT();
  const { relativeDay } = useFormat();
  const facts = [
    call.mood != null ? { label: t.topic.mood, value: `${call.mood}/10` } : null,
    call.sleep_hours != null ? { label: t.topic.sleep, value: `${call.sleep_hours} h` } : null,
    call.meds_taken != null
      ? { label: t.topic.medicines, value: call.meds_taken ? t.tables.taken : t.tables.missed }
      : null,
  ].filter((x): x is { label: string; value: string } => !!x);

  return (
    <View style={styles.detailBox}>
      <View style={styles.detailHead}>
        {onBack ? (
          <Pressable accessibilityRole="link" onPress={onBack} hitSlop={8} style={styles.back}>
            <Icon name="chevron-back" size={18} color={color.primary} />
            <Text style={styles.backText}>{t.tables.backToCalls}</Text>
          </Pressable>
        ) : null}
        <View style={styles.itemTop}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={styles.detailTitle}>
              {showMember ? call.member_name : relativeDay(call.started_at)}
            </Text>
            <Direction
              call={call}
              extra={[
                showMember ? relativeDay(call.started_at) : null,
                t.calls.minutes(Math.max(1, Math.round(call.duration_s / 60))),
                call.channel === 'app' ? t.calls.app : t.calls.phone,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          </View>
          <CallBadge call={call} />
        </View>
        {call.summary ? <ShareCall call={call} memberId={call.member_id} /> : null}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.detailBody}>
        {facts.length ? (
          <View style={styles.facts}>
            {facts.map((f) => (
              <Fact key={f.label} {...f} />
            ))}
          </View>
        ) : null}

        {call.summary ? (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>{t.tables.summary}</Text>
            <Text style={styles.body}>{call.summary}</Text>
          </View>
        ) : null}

        {call.transcript?.length ? (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>{t.tables.transcript}</Text>
            <View style={{ gap: space.sm }}>
              {call.transcript.map((line, i) => {
                const mine = line.who !== 'sannidhi';
                // Name the speaker only when it changes; the side already says who is talking.
                const newSpeaker = i === 0 || call.transcript![i - 1].who !== line.who;
                return (
                  <View key={i} style={[styles.bubbleRow, mine && { justifyContent: 'flex-end' }]}>
                    <View style={[styles.bubble, mine ? styles.bubbleMember : styles.bubbleSannidhi]}>
                      {newSpeaker ? (
                        <Text style={styles.bubbleWho}>{mine ? call.member_name : t.calls.sannidhi}</Text>
                      ) : null}
                      <Text style={styles.bubbleText}>{line.text}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  watch: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  direction: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  // Tilted to a diagonal, like a phone's call log: ↗ outgoing, ↙ incoming.
  directionArrow: { transform: [{ rotate: '-45deg' }] },
  shareRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start' },
  shareText: { fontSize: font.small, fontWeight: '700', color: color.primary },
  watchText: { fontSize: font.small, fontWeight: '600' },
  pane: { flex: 1, gap: space.md, minHeight: 0 },
  listBox: {
    flex: 1,
    minHeight: 0,
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
    overflow: 'hidden',
  },
  listFoot: { borderTopWidth: 1, borderTopColor: color.border, paddingHorizontal: space.md, paddingVertical: space.xs },
  empty: { padding: space.xl, textAlign: 'center', color: color.textMuted, fontSize: font.body },
  item: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.xs,
    borderTopWidth: 1,
    borderTopColor: color.border,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  itemOn: { backgroundColor: color.primarySoft, borderLeftColor: color.primary },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  itemDate: { flex: 1, minWidth: 0, fontSize: font.body, fontWeight: '700', color: color.text },
  itemText: { fontSize: font.small, color: color.textMuted, lineHeight: 21 },
  detailBox: {
    flex: 1,
    minHeight: 0,
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
    overflow: 'hidden',
  },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xl },
  detailHead: {
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
    gap: space.sm,
  },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  backText: { fontSize: font.small, fontWeight: '700', color: color.primary },
  detailTitle: { fontSize: font.title, fontWeight: '700', color: color.text },
  detailBody: { padding: space.xl, gap: space.xl },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  fact: {
    minWidth: 120,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    backgroundColor: color.bg,
    gap: 2,
  },
  factValue: { fontSize: font.large, fontWeight: '700', color: color.text },
  factLabel: { fontSize: font.small, color: color.textMuted },
  block: { gap: space.sm },
  blockTitle: { fontSize: font.small, fontWeight: '700', color: color.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  body: { fontSize: font.body, color: color.text, lineHeight: 27 },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '80%', paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.lg, gap: 2 },
  bubbleSannidhi: { backgroundColor: color.bg, borderTopLeftRadius: 4 },
  bubbleMember: { backgroundColor: color.primarySoft, borderTopRightRadius: 4 },
  bubbleWho: { fontSize: 13, fontWeight: '700', color: color.textMuted },
  bubbleText: { fontSize: font.body, color: color.text, lineHeight: 26 },
});
