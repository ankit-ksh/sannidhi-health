import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  Body,
  Button,
  Card,
  color,
  font,
  layout,
  Page,
  radius,
  Small,
  space,
  StatusBadge,
  TextField,
} from '@sannidhi/ui';
import { CallControl, useClock } from '@/components/call-controls';
import { CallOrb } from '@/components/call-orb';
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
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const { user } = useSession();
  const member = useMember(id);
  const f = useFormat();
  const call = useCheckInCall(id);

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

  const crumbs =
    user?.role === 'care_lead'
      ? [
          { label: t.nav.members, onPress: () => router.navigate('/members') },
          ...(member.data
            ? [
                {
                  label: member.data.name,
                  onPress: () => router.navigate({ pathname: '/member/[id]', params: { id } }),
                },
              ]
            : []),
          { label: t.call.title },
        ]
      : [{ label: t.nav.home, onPress: () => router.navigate(home) }, { label: t.call.title }];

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
          <Small>{call.voice ? t.call.micHint : t.call.typeHint}</Small>
        </Card>
      ) : null}

      {call.phase === 'ended' && call.result ? (
        <Card style={styles.card}>
          <StatusBadge value={call.result.status} size="lg" />
          <Body>{call.result.summary}</Body>
          <Small>{t.call.thanks}</Small>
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
      {call.lines.length ? <Captions lines={call.lines} interim={call.interim} /> : null}
      {live && !call.voice && call.phase === 'listening' ? (
        <TypedAnswer onSend={call.sendTyped} />
      ) : null}
    </>
  );

  const controls = (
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
          <CallControl
            icon={call.speaker ? 'volume-high' : 'volume-low'}
            label={t.call.speaker}
            hint={call.speaker ? t.call.speakerOn : t.call.speakerOff}
            on={call.speaker}
            onPress={call.toggleSpeaker}
          />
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
          variant="secondary"
          onPress={() => (router.canGoBack() ? router.back() : router.navigate(home))}
        />
      )}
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

function Captions({ lines, interim }: { lines: { who: string; text: string }[]; interim: string }) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    ref.current?.scrollToEnd({ animated: true });
  }, [lines.length, interim]);
  return (
    <ScrollView ref={ref} style={styles.captions} contentContainerStyle={{ gap: space.md }}>
      {lines.map((l, i) => (
        <View key={i} style={[styles.bubble, l.who === 'member' ? styles.mine : styles.theirs]}>
          <Text style={styles.bubbleText}>{l.text}</Text>
        </View>
      ))}
      {interim ? (
        <View style={[styles.bubble, styles.mine, { opacity: 0.6 }]}>
          <Text style={styles.bubbleText}>{interim}</Text>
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
      <TextField
        value={text}
        onChangeText={setText}
        onSubmitEditing={send}
        placeholder={t.call.answerPlaceholder}
        accessibilityLabel={t.call.answerA11y}
        autoFocus
        style={{ flex: 1 }}
      />
      <Button label={t.call.send} onPress={send} />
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
    padding: space.lg,
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
  },
  transcriptTitle: { fontSize: font.small, fontWeight: '700', color: color.textMuted },
  head: { alignItems: 'center', gap: space.xs },
  name: { fontSize: font.title, fontWeight: '700', color: color.text, marginTop: space.sm },
  status: { fontSize: font.body, color: color.textMuted, textAlign: 'center' },
  middle: { flex: 1, minHeight: 0, width: '100%', maxWidth: 560, gap: space.md },
  calling: { fontSize: font.large, fontWeight: '700', color: color.text },
  card: { width: '100%', gap: space.md },
  captions: { flex: 1, minHeight: 0 },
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
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.xxl,
    paddingTop: space.sm,
    paddingBottom: space.lg,
  },
});
