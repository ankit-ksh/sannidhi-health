import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  Body,
  Button,
  Card,
  color,
  Dots,
  Icon,
  font,
  layout,
  Page,
  radius,
  Small,
  space,
  StatusBadge,
  Composer,
} from '@sannidhi/ui';
import { CallControl, useClock } from '@/components/call-controls';
import { CallOrb } from '@/components/call-orb';
import { AudioPickers } from '@/components/mic-picker';
import { PhoneRoute } from '@/components/phone-route';
import { useCheckInCall } from '@/hooks/use-check-in-call';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useMember } from '@/lib/queries';
import { cue } from '@/lib/sound';
import { homeFor, useSession } from '@/lib/session';

/**
 * The voice check-in, laid out like a phone call: who you are talking to and the call
 * time at the top, the conversation in the middle, and round controls at the bottom
 * (mute, speaker, end). It stays inside the normal app frame on every screen.
 */
export default function CallScreen() {
  const t = useT();
  const { id = '', scheduled } = useLocalSearchParams<{ id?: string; scheduled?: string }>();
  const { user } = useSession();
  const member = useMember(id);
  const f = useFormat();
  const call = useCheckInCall(id, scheduled === '1');

  const live = !['idle', 'ended', 'error'].includes(call.phase);
  const muted = call.muted && call.phase === 'listening';
  const home = user ? homeFor(user.role) : '/';
  const clock = useClock(live ? call.connectedAt : null);

  // A short phrase when Sannidhi comes on the line, and another once the check-in is saved.
  const wasLive = useRef(false);
  const saved = call.phase === 'ended' && !!call.result;
  useEffect(() => {
    if (live && !wasLive.current) cue('connected');
    wasLive.current = live;
  }, [live]);
  useEffect(() => {
    if (saved) cue('saved');
  }, [saved]);
  const [width, setWidth] = useState(0);
  // Answered a scheduled check-in: the call is already on, so start without another tap.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (scheduled === '1' && !autoStarted.current && call.phase === 'idle') {
      autoStarted.current = true;
      void call.start();
    }
  }, [scheduled, call]);

  // Only members call Sannidhi themselves.
  const crumbs = [
    { label: t.nav.home, onPress: () => router.navigate(home) },
    { label: t.call.title },
  ];

  const head = (
    <View style={styles.head}>
      <CallOrb phase={call.phase} level={muted ? 0 : call.level} label={t.call.phase[call.phase]} />
      <Text style={styles.name}>{t.call.sannidhi}</Text>
      <Text style={styles.status} accessibilityLiveRegion="polite">
        {muted ? t.call.muted : t.call.phase[call.phase]}
        {clock ? `  ·  ${clock}` : ''}
      </Text>
    </View>
  );

  const cards = (
    <>
      {call.phase === 'idle' ? (
        <Card style={styles.card}>
          {member.data ? (
            <Text style={styles.calling}>
              {t.call.calling(
                member.data.name,
                f.callLanguage(member.data.plan?.language ?? member.data.language),
              )}
            </Text>
          ) : null}
          <Body>{t.call.intro}</Body>
          <Small>{call.voice ? `${t.call.micHint} ${t.call.talkOver}` : t.call.typeHint}</Small>
          <AudioPickers preview />
        </Card>
      ) : null}

      {call.phase === 'ended' && call.result ? (
        <Card style={styles.card}>
          <StatusBadge value={call.result.status} size="lg" />
          <Body>{call.result.summary}</Body>
          {/* The member talks to Sannidhi; who else sees the call is not said here. */}
          <Small>{t.call.thanks}</Small>
        </Card>
      ) : null}

      {call.notice && live ? (
        <Card style={styles.card}>
          <Body>{call.notice === 'mic-blocked' ? t.call.micBlocked : t.call.noRecogniser}</Body>
        </Card>
      ) : null}

      {call.noVoice && live ? (
        <Card style={styles.card}>
          <Body>{t.call.noVoice}</Body>
        </Card>
      ) : null}

      {call.phase === 'error' ? (
        <Card style={styles.card}>
          <Body>{t.common.error}</Body>
        </Card>
      ) : null}
    </>
  );

  const transcript = (
    <>
      {call.lines.length ? (
        <Captions
          lines={call.lines}
          interim={call.interim}
          hearing={call.hearing && !muted}
          onSend={call.sendNow}
          you={t.call.you}
        />
      ) : null}
      {live && !call.voice && call.phase === 'listening' ? (
        <TypedAnswer onSend={call.sendTyped} />
      ) : null}
    </>
  );

  const controls = (
    <View style={styles.controlsWrap}>
      <View style={styles.controls}>
        {live ? (
          <>
            <CallControl
              icon={call.muted ? 'mic-off' : 'mic'}
              label={call.muted ? t.call.unmute : t.call.mute}
              on={call.muted}
              onPress={call.toggleMute}
              disabled={!call.voice}
            />
            {/* Phones only: earpiece or loudspeaker. The web picks devices from lists. */}
            {Platform.OS !== 'web' ? (
              <CallControl
                icon={call.speaker ? 'volume-high' : 'volume-low'}
                label={t.call.speaker}
                hint={call.speaker ? t.call.speakerOn : t.call.speakerOff}
                on={call.speaker}
                onPress={call.toggleSpeaker}
              />
            ) : null}
            <CallControl
              icon="call"
              label={t.call.end}
              tone="end"
              onPress={call.end}
              busy={call.phase === 'finishing'}
            />
          </>
        ) : call.phase === 'idle' ? (
          <CallControl
            icon="call"
            label={t.call.start}
            tone="start"
            onPress={call.start}
            disabled={!id}
          />
        ) : (
          <Button
            label={t.call.back}
            icon="arrow-back"
            variant="secondary"
            onPress={() => (router.canGoBack() ? router.back() : router.navigate(home))}
          />
        )}
      </View>
      {live && call.voice ? (
        <>
          <AudioPickers
            level={call.muted ? 0 : call.level}
            onMic={call.setMic}
            onSpeaker={call.setSpeaker}
          />
          <PhoneRoute />
        </>
      ) : null}
    </View>
  );

  // Wide screens: the call (who, time, controls) on the left, the live transcript on the right.
  const split = width >= layout.columns && call.phase !== 'idle';

  return (
    <Page crumbs={crumbs} scroll={false}>
      <View
        style={split ? styles.split : styles.screen}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {split ? (
          <>
            <View style={styles.side}>
              {head}
              {cards}
              {controls}
            </View>
            <View style={styles.transcript}>
              <Text style={styles.transcriptTitle}>{t.call.transcript}</Text>
              {transcript}
            </View>
          </>
        ) : (
          <>
            {head}
            <View style={styles.middle}>
              {cards}
              {transcript}
            </View>
            {controls}
          </>
        )}
      </View>
    </Page>
  );
}

/**
 * The call as a chat: Sannidhi on the left, the member on the right, each run of lines
 * under the speaker's name. While the member talks, a live bubble shows it is heard.
 */
function Captions({
  lines,
  interim,
  hearing,
  you,
  onSend,
}: {
  lines: { who: 'sannidhi' | 'member'; text: string }[];
  interim: string;
  hearing: boolean;
  you: string;
  /** Send the answer now, without waiting for a pause. */
  onSend: () => void;
}) {
  const t = useT();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const live = interim || hearing;
  useEffect(() => {
    ref.current?.scrollToEnd({ animated: true });
  }, [lines.length, interim, hearing]);
  const name = (who: 'sannidhi' | 'member') => (who === 'member' ? you : t.call.sannidhi);
  const lastWho = lines.at(-1)?.who;
  return (
    <ScrollView ref={ref} style={styles.captions} contentContainerStyle={{ gap: space.sm }}>
      {lines.map((l, i) => {
        const mine = l.who === 'member';
        const first = i === 0 || lines[i - 1].who !== l.who;
        return (
          <View
            key={i}
            style={[styles.line, mine ? styles.lineMine : null, first && i ? styles.newRun : null]}>
            {first ? <Text style={styles.speaker}>{name(l.who)}</Text> : null}
            <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
              <Text style={styles.bubbleText}>{l.text}</Text>
            </View>
          </View>
        );
      })}
      {live ? (
        <View style={[styles.line, styles.lineMine, lastWho !== 'member' ? styles.newRun : null]}>
          {lastWho !== 'member' ? <Text style={styles.speaker}>{you}</Text> : null}
          <View style={[styles.bubble, styles.mine, { opacity: 0.7 }]}>
            {interim ? (
              <Text style={styles.bubbleText}>{interim}</Text>
            ) : (
              <View style={styles.hearingRow}>
                <Dots size="sm" tint={color.primary} />
                <Text style={styles.hearingText}>{t.call.hearing}</Text>
              </View>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.call.sendNowA11y}
            onPress={onSend}
            hitSlop={8}
            style={({ pressed }) => [styles.sendNow, pressed && { opacity: 0.8 }]}>
            <Icon name="send" size={16} color={color.primaryText} />
            <Text style={styles.sendNowText}>{t.call.sendNow}</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

function TypedAnswer({ onSend }: { onSend: (text: string) => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const send = () => {
    if (!text.trim()) return;
    onSend(text.trim());
    setText('');
  };
  return (
    <View style={styles.typed}>
      <Composer
        value={text}
        onChangeText={setText}
        onSend={send}
        placeholder={t.call.answerPlaceholder}
        accessibilityLabel={t.call.answerA11y}
        sendLabel={t.call.send}
        autoFocus
        singleLine
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, minHeight: 0, alignItems: 'center', gap: space.lg },
  split: { flex: 1, minHeight: 0, flexDirection: 'row', gap: space.xl },
  side: {
    width: 360,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
  },
  transcript: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    gap: space.md,
    paddingLeft: space.xl,
    borderLeftWidth: 1,
    borderLeftColor: color.border,
  },
  transcriptTitle: { fontSize: font.small, fontWeight: '700', color: color.textMuted },
  head: { alignItems: 'center', gap: space.xs },
  name: { fontSize: font.title, fontWeight: '700', color: color.text, marginTop: space.sm },
  status: { fontSize: font.body, color: color.textMuted, textAlign: 'center' },
  middle: { flex: 1, minHeight: 0, width: '100%', maxWidth: 560, gap: space.md },
  calling: { fontSize: font.large, fontWeight: '700', color: color.text },
  card: { width: '100%', gap: space.md },
  captions: { flex: 1, minHeight: 0 },
  line: { alignItems: 'flex-start', gap: 4 },
  lineMine: { alignItems: 'flex-end' },
  newRun: { marginTop: space.md },
  speaker: { fontSize: font.small, fontWeight: '700', color: color.textMuted, marginHorizontal: 4 },
  hearingRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  hearingText: { fontSize: font.body, color: color.textMuted },
  sendNow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'flex-end',
    marginTop: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: 999,
    backgroundColor: color.primary,
  },
  sendNowText: { fontSize: font.small, fontWeight: '700', color: color.primaryText },
  bubble: { padding: space.md, borderRadius: radius.lg, maxWidth: '85%' },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  mine: { alignSelf: 'flex-end', backgroundColor: color.primarySoft },
  bubbleText: { fontSize: font.large, color: color.text, lineHeight: 30 },
  typed: { flexDirection: 'row', gap: space.sm, width: '100%' },
  controlsWrap: { alignItems: 'center', gap: space.md, paddingBottom: space.lg },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.xxl,
    paddingTop: space.sm,
  },
});
