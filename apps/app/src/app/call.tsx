import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Body, Button, Card, Screen, Small, StatusBadge } from '@/components/ui';
import { type CallPhase, useCheckInCall } from '@/hooks/use-check-in-call';
import { color, font, radius, space, touch } from '@/lib/theme';

const PHASE: Record<CallPhase, { hi: string; en: string }> = {
  idle: { hi: 'Taiyaar', en: 'Ready' },
  connecting: { hi: 'Jod rahe hain…', en: 'Connecting…' },
  speaking: { hi: 'Sannidhi bol rahi hai', en: 'Sannidhi is speaking' },
  listening: { hi: 'Boliye, main sun rahi hoon', en: 'Your turn, I am listening' },
  thinking: { hi: 'Ek pal…', en: 'One moment…' },
  finishing: { hi: 'Call save ho rahi hai…', en: 'Saving the call…' },
  ended: { hi: 'Call poori hui', en: 'Call finished' },
  error: { hi: 'Kuch gadbad hui', en: 'Something went wrong' },
};

/**
 * The in-app voice check-in. Big, calm, one thing at a time: who is talking, what was
 * said (captions), and one button to end. Typed answers where the browser cannot listen.
 */
export default function CallScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const call = useCheckInCall(id ?? '');
  const live = !['idle', 'ended', 'error'].includes(call.phase);
  const label = PHASE[call.phase];

  return (
    <Screen scroll={false}>
      <View style={styles.wrap}>
        <View
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${label.hi}. ${label.en}`}
          style={[styles.orb, orbStyle(call.phase)]}>
          <Text style={styles.orbIcon}>{call.phase === 'listening' ? '👂' : '🎙'}</Text>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.phaseHi}>{label.hi}</Text>
          <Small>{label.en}</Small>
        </View>

        {call.phase === 'idle' ? (
          <Card style={styles.card}>
            <Body>
              Sannidhi aapse neend, dawai aur mann ke baare mein do minute baat karegi.
            </Body>
            <Small>
              A two-minute check-in in Hindi. {call.voice
                ? 'Allow the microphone when asked.'
                : 'This browser cannot listen, so you can type your answers.'}
            </Small>
            <Button label="Shuru karein · Start" onPress={call.start} disabled={!id} />
          </Card>
        ) : null}

        {call.phase === 'ended' && call.result ? (
          <Card style={styles.card}>
            <StatusBadge value={call.result.status} size="lg" />
            <Body>{call.result.summary}</Body>
            <Small>Dhanyavaad. Aapke Care Lead ko yeh update mil gaya hai.</Small>
          </Card>
        ) : null}

        {call.lines.length ? <Captions lines={call.lines} interim={call.interim} /> : null}

        {live && !call.voice && call.phase === 'listening' ? (
          <TypedAnswer onSend={call.sendTyped} />
        ) : null}

        {call.phase === 'error' ? (
          <Card style={styles.card}>
            <Body>{call.error}</Body>
          </Card>
        ) : null}

        <View style={styles.actions}>
          {live ? (
            <Button
              label="Call khatam karein · End call"
              variant="secondary"
              onPress={call.end}
              loading={call.phase === 'finishing'}
            />
          ) : (
            <Button label="Wapas jaayein · Go back" variant="secondary" onPress={() => router.back()} />
          )}
        </View>
      </View>
    </Screen>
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
  const [text, setText] = useState('');
  const send = () => {
    if (!text.trim()) return;
    onSend(text.trim());
    setText('');
  };
  return (
    <View style={styles.typed}>
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={send}
        placeholder="Apna jawaab likhiye · Type your answer"
        accessibilityLabel="Your answer"
        autoFocus
        style={styles.input}
      />
      <Button label="Bhejein" onPress={send} />
    </View>
  );
}

function orbStyle(phase: CallPhase) {
  if (phase === 'listening') return { backgroundColor: color.primarySoft, borderColor: color.primary };
  if (phase === 'speaking') return { backgroundColor: color.primary, borderColor: color.primary };
  return { backgroundColor: color.surface, borderColor: color.border };
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', gap: space.lg, paddingTop: space.xl, width: '100%' },
  orb: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbIcon: { fontSize: 52 },
  phaseHi: { fontSize: font.title, fontWeight: '700', color: color.text },
  card: { width: '100%', maxWidth: 560, gap: space.md },
  captions: { width: '100%', maxWidth: 560, flexGrow: 0, flexShrink: 1, maxHeight: 360 },
  bubble: { padding: space.md, borderRadius: radius.lg, maxWidth: '85%' },
  theirs: { alignSelf: 'flex-start', backgroundColor: color.surface, borderWidth: 1, borderColor: color.border },
  mine: { alignSelf: 'flex-end', backgroundColor: color.primarySoft },
  bubbleText: { fontSize: font.large, color: color.text, lineHeight: 28 },
  typed: { flexDirection: 'row', gap: space.sm, width: '100%', maxWidth: 560 },
  input: {
    flex: 1,
    minHeight: touch,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: font.body,
    backgroundColor: color.surface,
  },
  actions: { paddingBottom: space.xl },
});
