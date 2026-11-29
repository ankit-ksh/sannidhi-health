import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  Body,
  Button,
  Card,
  color,
  font,
  Icon,
  Page,
  radius,
  Small,
  space,
  StatusBadge,
  TextField,
  FormActions,
} from '@sannidhi/ui';
import { CallOrb } from '@/components/call-orb';
import { useCheckInCall } from '@/hooks/use-check-in-call';
import { useT } from '@/i18n';
import { useExitFocusOnLeave, useFocusMode } from '@/lib/focus';
import { useFormat } from '@/lib/format';
import { useMember } from '@/lib/queries';
import { homeFor, useSession } from '@/lib/session';

/**
 * The in-app voice check-in, inside the normal app frame. Calm, one thing at a time: who is
 * talking, what was said, one button to end. "Full screen" hides everything else on request.
 */
export default function CallScreen() {
  const t = useT();
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const { user } = useSession();
  const member = useMember(id);
  const f = useFormat();
  const call = useCheckInCall(id);
  const { focused, setFocused } = useFocusMode();
  useExitFocusOnLeave();

  const live = !['idle', 'ended', 'error'].includes(call.phase);
  const label = t.call.phase[call.phase];
  const home = user ? homeFor(user.role) : '/';

  const crumbs =
    user?.role === 'care_lead'
      ? [
          { label: t.nav.members, onPress: () => router.navigate('/members') },
          ...(member.data
            ? [{ label: member.data.name, onPress: () => router.navigate({ pathname: '/member/[id]', params: { id } }) }]
            : []),
          { label: t.call.title },
        ]
      : [{ label: t.nav.home, onPress: () => router.navigate(home) }, { label: t.call.title }];

  const focusButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={focused ? t.call.exitFocus : t.call.focus}
      onPress={() => setFocused(!focused)}
      hitSlop={8}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.focusBtn,
        (pressed || hovered) && { backgroundColor: color.primarySoft },
      ]}>
      <Icon name={focused ? 'contract-outline' : 'expand-outline'} size={20} color={color.primary} />
      <Text style={styles.focusText}>{focused ? t.call.exitFocus : t.call.focus}</Text>
    </Pressable>
  );

  return (
    <Page
      crumbs={focused ? undefined : crumbs}
      title={focused ? undefined : t.call.title}
      actions={focusButton}>
      {focused ? <View style={styles.focusBar}>{focusButton}</View> : null}
      <View style={styles.wrap}>
        <CallOrb phase={call.phase} level={call.level} label={label} />
        <Text style={styles.phase}>{label}</Text>

        {call.phase === 'idle' ? (
          <Card style={styles.card}>
            {member.data ? (
              <Text style={styles.calling}>
                {t.call.calling(member.data.name, f.callLanguage(member.data.plan?.language ?? member.data.language))}
              </Text>
            ) : null}
            <Body>{t.call.intro}</Body>
            <Small>{call.voice ? t.call.micHint : t.call.typeHint}</Small>
            <FormActions>
              <Button label={t.call.start} onPress={call.start} disabled={!id} />
            </FormActions>
          </Card>
        ) : null}

        {call.phase === 'ended' && call.result ? (
          <Card style={styles.card}>
            <StatusBadge value={call.result.status} size="lg" />
            <Body>{call.result.summary}</Body>
            <Small>{t.call.thanks}</Small>
          </Card>
        ) : null}

        {call.lines.length ? <Captions lines={call.lines} interim={call.interim} /> : null}

        {live && !call.voice && call.phase === 'listening' ? (
          <TypedAnswer onSend={call.sendTyped} />
        ) : null}

        {call.phase === 'error' ? (
          <Card style={styles.card}>
            <Body>{t.common.error}</Body>
          </Card>
        ) : null}

        <View style={styles.actions}>
          {live ? (
            <Button
              label={t.call.end}
              variant="secondary"
              onPress={call.end}
              loading={call.phase === 'finishing'}
            />
          ) : (
            <Button label={t.call.back} variant="secondary" onPress={() => router.back()} />
          )}
        </View>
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
  calling: { fontSize: font.large, fontWeight: '700', color: color.text },
  wrap: { alignItems: 'center', gap: space.lg, width: '100%' },
  phase: { fontSize: font.title, fontWeight: '700', color: color.text, textAlign: 'center' },
  card: { width: '100%', maxWidth: 560, gap: space.md },
  captions: { width: '100%', maxWidth: 560, flexGrow: 0, flexShrink: 1, maxHeight: 360 },
  bubble: { padding: space.md, borderRadius: radius.lg, maxWidth: '85%' },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  mine: { alignSelf: 'flex-end', backgroundColor: color.primarySoft },
  bubbleText: { fontSize: font.large, color: color.text, lineHeight: 30 },
  typed: { flexDirection: 'row', gap: space.sm, width: '100%', maxWidth: 560 },
  actions: { paddingBottom: space.xl },
  focusBar: { alignItems: 'flex-end' },
  focusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
  },
  focusText: { fontSize: font.small, fontWeight: '700', color: color.primary },
});
