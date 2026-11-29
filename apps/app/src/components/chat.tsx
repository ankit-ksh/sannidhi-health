import { router } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  Button,
  color,
  Dialog,
  Dots,
  ErrorState,
  Fab,
  ErrorText,
  FieldLabel,
  font,
  Icon,
  Pager,
  radius,
  SearchField,
  Segmented,
  Small,
  space,
  SplitView,
  StatusBadge,
  touch,
  useIsWide,
} from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { ChatItem, ChatMessage } from '@/lib/api';
import { useFormat } from '@/lib/format';
import {
  useChatPeople,
  useChats,
  useChatThread,
  useOpenDirect,
  useSendMessage,
} from '@/lib/queries';
import { cue } from '@/lib/sound';
import { useListState } from '@/lib/use-list';

/** What a chat is called: a member's care group, or the other person in a private chat. */
export function useChatTitle() {
  const t = useT();
  return (c: ChatItem) =>
    c.kind === 'group'
      ? t.chat.group(c.member_name)
      : t.chat.direct(c.other_name ?? '', c.member_name);
}

/**
 * Messages like any chat app: conversations on the left, the open one on the right
 * (phones: one at a time, with a way back). Newest activity first.
 */
export function ChatInbox({ openId }: { openId?: number }) {
  const t = useT();
  const list = useListState({ size: 12 });
  const chats = useChats(list.params);
  const [picked, setPicked] = useState<number | null>(openId ?? null);
  const [newOpen, setNewOpen] = useState(false);
  const items = chats.data?.items ?? [];
  const wide = useIsWide();
  // Wide screens show a chat straight away, like any chat app: the newest one. Phones open
  // a chat as its own screen (`?chat=`), so the top bar shows it and Back returns here.
  const open = wide ? (picked ?? items[0]?.id ?? null) : (openId ?? null);
  const pick = (id: number) =>
    wide ? setPicked(id) : router.push({ pathname: '/messages', params: { chat: String(id) } });

  const listPane = (
    <View style={styles.pane}>
      <View style={styles.listTools}>
        <View style={{ flex: 1 }}>
          <SearchField value={list.search} onChange={list.setSearch} placeholder={t.chat.search} />
        </View>
        {wide ? (
          <Button label={t.chat.newChat} variant="secondary" onPress={() => setNewOpen(true)} />
        ) : null}
      </View>
      <View style={styles.box}>
        {chats.isError ? (
          <ErrorState onRetry={() => void chats.refetch()} />
        ) : !chats.data ? (
          <View style={styles.center}>
            <Dots />
          </View>
        ) : items.length ? (
          <ScrollView>
            {items.map((c, i) => (
              <ChatRow
                key={c.id}
                c={c}
                first={i === 0}
                on={c.id === open}
                onPress={() => pick(c.id)}
              />
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.empty}>{t.chat.noChats}</Text>
        )}
        {chats.data && chats.data.total > list.size ? (
          <View style={styles.foot}>
            <Pager
              page={list.page}
              size={list.size}
              total={chats.data.total}
              onPage={list.setPage}
              busy={chats.isFetching}
            />
          </View>
        ) : null}
      </View>
      {/* Phones: a floating "new message" button, like a chat app. */}
      {wide ? null : (
        <Fab icon="create-outline" label={t.chat.newChat} onPress={() => setNewOpen(true)} />
      )}
      {newOpen ? (
        <NewChat
          onClose={() => setNewOpen(false)}
          onOpened={(id) => {
            setNewOpen(false);
            pick(id);
          }}
        />
      ) : null}
    </View>
  );

  return (
    <SplitView
      open={open != null}
      list={listPane}
      detail={
        open != null ? (
          <ChatThreadView key={open} id={open} />
        ) : (
          <View style={[styles.box, styles.center]}>
            <Small>{t.chat.pick}</Small>
          </View>
        )
      }
    />
  );
}

function ChatRow({
  c,
  first,
  on,
  onPress,
}: {
  c: ChatItem;
  first: boolean;
  on: boolean;
  onPress: () => void;
}) {
  const title = useChatTitle()(c);
  const { relativeDay } = useFormat();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ hovered }: { hovered?: boolean }) => [
        styles.row,
        first && { borderTopWidth: 0 },
        hovered && !on && { backgroundColor: color.bg },
        on && styles.rowOn,
      ]}>
      <View style={[styles.avatar, c.kind === 'group' && styles.avatarGroup]}>
        <Icon name={c.kind === 'group' ? 'people' : 'person'} size={20} color={color.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={styles.rowTop}>
          <Text style={[styles.rowTitle, c.unread > 0 && { fontWeight: '800' }]} numberOfLines={1}>
            {title}
          </Text>
          {c.last ? <Text style={styles.rowWhen}>{relativeDay(c.last.at)}</Text> : null}
        </View>
        <View style={styles.rowTop}>
          <Text style={styles.rowText} numberOfLines={1}>
            {c.last ? `${c.last.author}: ${c.last.text}` : ''}
          </Text>
          {c.unread ? (
            <View style={styles.unread}>
              <Text style={styles.unreadText}>{c.unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const PAGE = 30;

/** One conversation: messages oldest to newest, the composer at the bottom. */
/** A chat's name and who is in it, for the phone top bar (same query as the thread). */
export function useChatHeading(id: number | undefined) {
  const t = useT();
  const title = useChatTitle();
  const data = useChatThread(id ?? null, PAGE).data;
  return data
    ? { title: title(data.chat), people: t.chat.people(data.people.join(', ')) }
    : undefined;
}

function ChatThreadView({ id }: { id: number }) {
  const t = useT();
  const wide = useIsWide(); // phones show the chat's name in the top bar instead
  const [size, setSize] = useState(PAGE);
  const thread = useChatThread(id, size);
  const send = useSendMessage(id);
  const [text, setText] = useState('');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const title = useChatTitle();
  const data = thread.data;
  const newest = data?.items.at(-1)?.id;

  // Follow new messages to the bottom (but not when loading earlier ones).
  useEffect(() => {
    if (newest) setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 0);
  }, [newest]);

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    send.mutate(
      { text: body },
      {
        onSuccess: () => {
          setText('');
          cue('sent');
        },
      },
    );
  };

  return (
    <View style={styles.box}>
      {wide && data ? (
        <View style={styles.head}>
          <Text style={styles.headTitle} numberOfLines={1}>
            {title(data.chat)}
          </Text>
          <Text style={styles.headPeople} numberOfLines={1}>
            {t.chat.people(data.people.join(', '))}
          </Text>
        </View>
      ) : null}

      {thread.isError ? (
        <ErrorState onRetry={() => void thread.refetch()} />
      ) : !data ? (
        <View style={[styles.center, { flex: 1 }]}>
          <Dots />
        </View>
      ) : (
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={styles.messages}>
          {data.chat.kind === 'group' ? (
            <View style={styles.safety}>
              <Icon name="shield-checkmark-outline" size={18} color={color.textMuted} />
              <Small style={{ flex: 1 }}>{t.chat.safety}</Small>
            </View>
          ) : null}
          {data.has_more ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setSize((s) => s + PAGE)}
              style={styles.earlier}>
              <Text style={styles.earlierText}>{t.chat.earlier}</Text>
            </Pressable>
          ) : null}
          {data.items.length ? (
            data.items.map((m, i) => (
              <Bubble
                key={m.id}
                m={m}
                memberId={data.chat.member_id}
                newAuthor={i === 0 || data.items[i - 1].author_id !== m.author_id}
              />
            ))
          ) : (
            <Small style={{ textAlign: 'center' }}>{t.chat.none}</Small>
          )}
        </ScrollView>
      )}

      <View style={styles.composer}>
        <TextInput
          accessibilityLabel={t.chat.placeholder}
          value={text}
          onChangeText={setText}
          placeholder={t.chat.placeholder}
          placeholderTextColor={color.textMuted}
          multiline
          style={styles.input}
          onKeyPress={(e) => {
            // Web: Enter sends, Shift+Enter makes a new line.
            const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
            if (ev.key === 'Enter' && !ev.shiftKey) {
              (e as unknown as { preventDefault?: () => void }).preventDefault?.();
              submit();
            }
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.chat.sendA11y}
          disabled={!text.trim() || send.isPending}
          onPress={submit}
          style={({ pressed }) => [
            styles.send,
            (!text.trim() || send.isPending) && { opacity: 0.4 },
            pressed && { opacity: 0.85 },
          ]}>
          {send.isPending ? (
            <Dots size="sm" tint={color.primaryText} />
          ) : (
            <Icon name="send" size={20} color={color.primaryText} />
          )}
        </Pressable>
      </View>
      {send.error ? (
        <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>
          <ErrorText>{send.error.message}</ErrorText>
        </View>
      ) : null}
    </View>
  );
}

function Bubble({
  m,
  memberId,
  newAuthor,
}: {
  m: ChatMessage;
  memberId: string;
  newAuthor: boolean;
}) {
  const t = useT();
  const { relativeDay } = useFormat();
  const sannidhi = m.author_id == null;
  return (
    <View
      style={[
        styles.bubbleRow,
        m.mine && { alignItems: 'flex-end' },
        !newAuthor && { marginTop: -space.sm },
      ]}>
      {newAuthor && !m.mine ? <Text style={styles.author}>{m.author}</Text> : null}
      <View
        style={[
          styles.bubble,
          m.mine ? styles.bubbleMine : sannidhi ? styles.bubbleSannidhi : styles.bubbleTheirs,
        ]}>
        {m.call ? (
          <View style={styles.callCard}>
            <View style={styles.callTop}>
              <Icon name="call-outline" size={16} color={color.primary} />
              <Text style={styles.callTitle} numberOfLines={1}>
                {t.chat.sharedCall(relativeDay(m.call.at))}
              </Text>
              {m.call.status ? <StatusBadge value={m.call.status} /> : null}
            </View>
            <Text style={styles.callText}>{m.call.summary ?? t.chat.hiddenCall}</Text>
            {m.call.summary ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push(`/member/${memberId}/calls` as never)}>
                <Text style={styles.link}>{t.chat.openCall}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {m.text ? <Text style={styles.bubbleText}>{m.text}</Text> : null}
        <Text style={styles.when}>{relativeDay(m.at)}</Text>
      </View>
    </View>
  );
}

/** Start (or reopen) a private chat with someone around one of my members. */
function NewChat({ onClose, onOpened }: { onClose: () => void; onOpened: (id: number) => void }) {
  const t = useT();
  const groups = (useChats({ size: 50 }).data?.items ?? []).filter((c) => c.kind === 'group');
  const [member, setMember] = useState<string | null>(null);
  const about = member ?? groups[0]?.member_id ?? null;
  const people = useChatPeople(about);
  const [to, setTo] = useState<string | null>(null);
  const openDirect = useOpenDirect();
  const target = to && people.data?.some((p) => p.id === to) ? to : null;

  return (
    <Dialog
      visible
      title={t.chat.newTitle}
      onClose={onClose}
      actions={
        <>
          <Button label={t.common.cancel} variant="ghost" onPress={onClose} />
          <Button
            label={t.chat.start}
            disabled={!about || !target}
            loading={openDirect.isPending}
            onPress={() =>
              about &&
              target &&
              openDirect.mutate(
                { member_id: about, user_id: target },
                { onSuccess: (c) => onOpened(c.id) },
              )
            }
          />
        </>
      }>
      {groups.length > 1 ? (
        <View style={styles.field}>
          <FieldLabel>{t.chat.about}</FieldLabel>
          <Segmented
            label={t.chat.about}
            value={about ?? ''}
            onChange={(v) => {
              setMember(v);
              setTo(null);
            }}
            options={groups.map((g) => ({ value: g.member_id, label: g.member_name }))}
          />
        </View>
      ) : null}
      <View style={styles.field}>
        <FieldLabel>{t.chat.to}</FieldLabel>
        {!people.data ? (
          <Dots size="sm" />
        ) : people.data.length ? (
          <Segmented
            label={t.chat.to}
            value={target ?? ''}
            onChange={setTo}
            options={people.data.map((p) => ({ value: p.id, label: p.name }))}
          />
        ) : (
          <Small>{t.chat.noPeople}</Small>
        )}
      </View>
      <ErrorText>{openDirect.error?.message}</ErrorText>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1, gap: space.md, minHeight: 0 },
  listTools: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  box: {
    flex: 1,
    minHeight: 0,
    // Flat: on the page itself, a rule above instead of a card's frame.
    borderTopWidth: 1,
    borderTopColor: color.border,
    overflow: 'hidden',
  },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xl },
  empty: { padding: space.xl, textAlign: 'center', color: color.textMuted, fontSize: font.body },
  foot: {
    borderTopWidth: 1,
    borderTopColor: color.border,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopColor: color.border,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  rowOn: { backgroundColor: color.primarySoft, borderLeftColor: color.primary },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rowTitle: { flex: 1, minWidth: 0, fontSize: font.body, fontWeight: '700', color: color.text },
  rowWhen: { fontSize: 12, color: color.textMuted },
  rowText: { flex: 1, minWidth: 0, fontSize: font.small, color: color.textMuted },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg,
  },
  avatarGroup: { backgroundColor: color.primarySoft },
  unread: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { fontSize: 12, fontWeight: '700', color: color.primaryText },
  head: {
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
    gap: 2,
  },
  headTitle: { fontSize: font.large, fontWeight: '700', color: color.text },
  headPeople: { fontSize: font.small, color: color.textMuted },
  messages: { padding: space.lg, gap: space.md },
  safety: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'flex-start',
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: color.bg,
  },
  earlier: { alignSelf: 'center', paddingVertical: space.xs, paddingHorizontal: space.md },
  earlierText: { fontSize: font.small, fontWeight: '700', color: color.primary },
  bubbleRow: { alignItems: 'flex-start', gap: 2 },
  author: { fontSize: 12, fontWeight: '700', color: color.textMuted, marginLeft: space.sm },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    gap: 4,
  },
  bubbleMine: { backgroundColor: color.primarySoft, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: color.bg, borderBottomLeftRadius: 4 },
  bubbleSannidhi: { backgroundColor: '#FFF6E5', borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: font.body, lineHeight: 25, color: color.text },
  when: { fontSize: 11, color: color.textMuted, alignSelf: 'flex-end' },
  callCard: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  callTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  callTitle: { flex: 1, minWidth: 0, fontSize: font.small, fontWeight: '700', color: color.text },
  callText: { fontSize: font.small, lineHeight: 21, color: color.text },
  link: { fontSize: font.small, fontWeight: '700', color: color.primary },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    padding: space.md,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  input: {
    flex: 1,
    minHeight: touch,
    maxHeight: 140,
    paddingHorizontal: space.md,
    paddingVertical: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
    fontSize: font.body,
    color: color.text,
  },
  send: {
    width: touch,
    height: touch,
    borderRadius: touch / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primary,
  },
  field: { gap: space.xs },
});
