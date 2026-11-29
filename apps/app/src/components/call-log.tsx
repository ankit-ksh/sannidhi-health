import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  color,
  Dialog,
  Dots,
  ErrorState,
  font,
  Icon,
  Pager,
  radius,
  Small,
  space,
  StatusBadge,
} from '@sannidhi/ui';
import { useTalk } from '@/components/talk';
import { useT } from '@/i18n';
import type { CallLogItem, Contact } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useCallLog, useContacts } from '@/lib/queries';
import { useListState } from '@/lib/use-list';

/**
 * A phone's call log: only the calls you were on, newest first. Each row says who, which
 * way (↗ you called, ↙ they called, red when missed), when and how long, with a button
 * to call back. A member's calls with Sannidhi open their summary.
 */
export function CallLog() {
  const t = useT();
  const list = useListState({ size: 10 });
  const log = useCallLog(list.params);
  const contacts = useContacts().data ?? [];
  const { call } = useTalk();
  const [opened, setOpened] = useState<CallLogItem | null>(null);
  const items = log.data?.items ?? [];

  const callBack = (item: CallLogItem) => {
    const who = contacts.find((c) => c.user_id === item.other_id);
    if (who) call(who);
  };

  return (
    <View style={styles.box}>
      {log.isError ? (
        <ErrorState onRetry={() => void log.refetch()} />
      ) : !log.data ? (
        <View style={styles.center}>
          <Dots />
        </View>
      ) : items.length ? (
        <ScrollView style={{ flex: 1 }}>
          {items.map((item, i) => (
            <LogRow
              key={`${item.kind}-${item.id}`}
              item={item}
              first={i === 0}
              canCall={!!item.other_id && contacts.some((c) => c.user_id === item.other_id)}
              onCall={() => callBack(item)}
              onOpen={item.kind === 'sannidhi' ? () => setOpened(item) : undefined}
            />
          ))}
        </ScrollView>
      ) : (
        <Text style={styles.empty}>{t.talk.noCalls}</Text>
      )}
      {log.data && log.data.total > list.size ? (
        <View style={styles.foot}>
          <Pager page={list.page} size={list.size} total={log.data.total} onPage={list.setPage} busy={log.isFetching} />
        </View>
      ) : null}
      {opened ? <SannidhiCall item={opened} onClose={() => setOpened(null)} /> : null}
    </View>
  );
}

function LogRow({
  item,
  first,
  canCall,
  onCall,
  onOpen,
}: {
  item: CallLogItem;
  first: boolean;
  canCall: boolean;
  onCall: () => void;
  onOpen?: () => void;
}) {
  const t = useT();
  const { relativeDay } = useFormat();
  const missed = item.outcome === 'missed' || item.outcome === 'declined';
  const incoming = item.direction === 'incoming';
  const what = [
    t.talk.outcome[item.outcome](incoming),
    relativeDay(item.at),
    item.duration_s ? t.talk.duration(item.duration_s) : null,
    item.channel === 'phone' ? t.talk.onPhone : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const body = (
    <>
      <View style={[styles.avatar, item.kind === 'sannidhi' && styles.avatarSannidhi]}>
        {item.kind === 'sannidhi' ? (
          <Icon name="chatbubble-ellipses" size={20} color={color.primaryText} />
        ) : (
          <Text style={styles.initial}>{item.other_name.charAt(0)}</Text>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[styles.name, missed && incoming && { color: color.danger }]} numberOfLines={1}>
          {item.other_name}
          {item.other_relation ? <Text style={styles.relation}>{`  ${item.other_relation}`}</Text> : null}
        </Text>
        <View style={styles.what}>
          <View style={styles.arrow}>
            <Icon
              name={incoming ? 'arrow-back' : 'arrow-forward'}
              size={14}
              color={missed ? color.danger : incoming ? color.primary : color.textMuted}
            />
          </View>
          <Text style={styles.whatText} numberOfLines={1}>
            {what}
          </Text>
        </View>
      </View>
      {item.check_in_status ? <StatusBadge value={item.check_in_status} /> : null}
    </>
  );

  return (
    <View style={[styles.row, first && { borderTopWidth: 0 }]}>
      {onOpen ? (
        <Pressable
          accessibilityRole="button"
          onPress={onOpen}
          style={({ hovered }: { hovered?: boolean }) => [styles.rowMain, hovered && { opacity: 0.85 }]}>
          {body}
        </Pressable>
      ) : (
        <View style={styles.rowMain}>{body}</View>
      )}
      {canCall ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.talk.callName(item.other_name)}
          onPress={onCall}
          hitSlop={6}
          style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
            styles.callBtn,
            (hovered || pressed) && { backgroundColor: color.primarySoft },
          ]}>
          <Icon name="call-outline" size={20} color={color.primary} />
        </Pressable>
      ) : null}
    </View>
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
            <View style={styles.avatar}>
              <Text style={styles.initial}>{c.name.charAt(0)}</Text>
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
  box: {
    flex: 1,
    minHeight: 0,
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
    overflow: 'hidden',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  empty: { padding: space.xl, textAlign: 'center', color: color.textMuted, fontSize: font.body },
  foot: { borderTopWidth: 1, borderTopColor: color.border, paddingHorizontal: space.md, paddingVertical: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primarySoft,
  },
  avatarSannidhi: { backgroundColor: color.primary },
  initial: { fontSize: font.large, fontWeight: '700', color: color.primary },
  name: { fontSize: font.body, fontWeight: '700', color: color.text },
  relation: { fontSize: font.small, fontWeight: '400', color: color.textMuted },
  what: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  arrow: { transform: [{ rotate: '-45deg' }] },
  whatText: { flex: 1, minWidth: 0, fontSize: font.small, color: color.textMuted },
  callBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.sm,
    borderRadius: radius.md,
  },
  summary: { fontSize: font.body, lineHeight: 26, color: color.text },
});
