import { router } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, color, font, Page, radius, space } from '@sannidhi/ui';
import { CallControl, useClock } from '@/components/call-controls';
import { AudioPickers } from '@/components/mic-picker';
import { PhoneRoute } from '@/components/phone-route';
import { useTalk, useTalkState } from '@/components/talk';
import { useT } from '@/i18n';

/**
 * A call with another person, laid out like the check-in call: who and how long at the
 * top, round Mute / Speaker / End call controls at the bottom.
 */
export default function TalkScreen() {
  const t = useT();
  const { session, callAgain } = useTalk();
  const state = useTalkState(session);
  const clock = useClock(state?.phase === 'live' ? state.connectedAt : null);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/calls'));

  if (!session || !state) {
    return (
      <Page title={t.talk.title}>
        <Card style={styles.card}>
          <Body>{t.talk.noCall}</Body>
          <Button
            label={t.calls.title}
            icon="time-outline"
            variant="secondary"
            onPress={() => router.navigate('/calls')}
          />
        </Card>
      </Page>
    );
  }

  const live = state.phase !== 'ended';
  const status =
    state.phase === 'ended' && state.ended ? t.talk.ended[state.ended] : t.talk.phase[state.phase];

  return (
    <Page
      crumbs={[{ label: t.calls.title, onPress: back }, { label: state.other.name }]}
      scroll={false}>
      <View style={styles.screen}>
        <View style={styles.head}>
          <View style={[styles.avatar, state.phase === 'live' && styles.avatarLive]}>
            <Text style={styles.initial}>{state.other.name.charAt(0)}</Text>
          </View>
          <Text style={styles.name}>{state.other.name}</Text>
          <Text style={styles.status} accessibilityLiveRegion="polite">
            {status}
            {clock ? `  ·  ${clock}` : ''}
          </Text>
          {state.micBlocked && live ? <Text style={styles.warn}>{t.talk.micBlocked}</Text> : null}
        </View>

        {live && !state.micBlocked ? (
          <>
            <AudioPickers
              level={state.level}
              onMic={session.setMic}
              onSpeaker={session.setSpeaker}
            />
            <PhoneRoute />
          </>
        ) : null}

        <View style={styles.controls}>
          {live ? (
            <>
              <CallControl
                icon={state.muted ? 'mic-off' : 'mic'}
                label={state.muted ? t.call.unmute : t.call.mute}
                on={state.muted}
                onPress={session.toggleMute}
                disabled={state.micBlocked}
              />
              {/* Phones only: earpiece or loudspeaker. The web picks devices from lists. */}
              {Platform.OS !== 'web' ? (
                <CallControl
                  icon={state.speaker ? 'volume-high' : 'volume-low'}
                  label={t.call.speaker}
                  hint={state.speaker ? t.call.speakerOn : t.call.speakerOff}
                  on={state.speaker}
                  onPress={session.toggleSpeaker}
                />
              ) : null}
              <CallControl icon="call" label={t.call.end} tone="end" onPress={session.hangUp} />
            </>
          ) : state.outgoing && state.ended !== 'ended' ? (
            // Nobody picked up (or it failed): go back, or ring them again.
            <View style={styles.after}>
              <Button label={t.call.back} icon="arrow-back" variant="secondary" onPress={back} />
              <Button label={t.talk.callAgain} icon="call" onPress={callAgain} />
            </View>
          ) : (
            <Button label={t.call.back} icon="arrow-back" variant="secondary" onPress={back} />
          )}
        </View>
      </View>
    </Page>
  );
}

const AVATAR = 132;

const styles = StyleSheet.create({
  card: { gap: space.md, alignItems: 'flex-start' },
  after: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md },
  screen: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'space-between' },
  head: { alignItems: 'center', gap: space.xs, paddingTop: space.xl },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primarySoft,
    borderWidth: 4,
    borderColor: color.surface,
    marginBottom: space.md,
  },
  avatarLive: { borderColor: color.primary },
  initial: { fontSize: 52, fontWeight: '700', color: color.primary },
  name: { fontSize: font.title, fontWeight: '700', color: color.text },
  status: { fontSize: font.body, color: color.textMuted, textAlign: 'center' },
  warn: {
    marginTop: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.md,
    backgroundColor: color.bg,
    fontSize: font.small,
    color: color.textMuted,
    textAlign: 'center',
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.xxl,
    paddingTop: space.sm,
    paddingBottom: space.lg,
  },
});
