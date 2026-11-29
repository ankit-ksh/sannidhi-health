import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { createContext, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button, color, Dialog, font, space } from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { Contact, TalkCall } from '@/lib/api';
import { useDeclineCall, useIncomingCalls, usePhoneCall } from '@/lib/queries';
import { canTalkInApp, ring } from '@/lib/rtc/peer';
import { TalkSession, type TalkState } from '@/lib/rtc/talk';

interface Talk {
  /** The call in progress, if any (it lives here, so it survives moving between pages). */
  session: TalkSession | null;
  /** Call someone: in the app, or on their phone if that is how they are reached. */
  call: (to: Pick<Contact, 'user_id' | 'name' | 'reach_by'>) => void;
  /** Whether this device can make in-app calls (web browsers can; Expo Go cannot). */
  inApp: boolean;
}

const TalkContext = createContext<Talk>({ session: null, call: () => {}, inApp: false });

export function useTalk() {
  return useContext(TalkContext);
}

/** The live state of a call (or null when there is none). */
export function useTalkState(session: TalkSession | null): TalkState | null {
  const noop = () => () => {};
  const none = () => null;
  return useSyncExternalStore(
    session ? session.subscribe : noop,
    session ? session.getState : none,
    session ? session.getState : none,
  );
}

/**
 * Calls between people for the whole signed-in app: places calls, keeps the one in
 * progress, and rings when someone calls you (checked every few seconds).
 */
export function TalkProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<TalkSession | null>(null);
  const state = useTalkState(session);
  const busy = !!state && state.phase !== 'ended';
  const inApp = canTalkInApp();
  const incoming = useIncomingCalls(inApp && !busy).data?.[0] ?? null;
  const phone = usePhoneCall();

  const refresh = () => void qc.invalidateQueries({ queryKey: ['call-log'] });

  const call: Talk['call'] = (to) => {
    if (to.reach_by === 'phone' || !inApp) {
      phone.mutate(to.user_id, {
        onSuccess: (c) => {
          if (c.tel) void Linking.openURL(`tel:${c.tel.replace(/\s/g, '')}`).catch(() => {});
        },
      });
      return;
    }
    if (busy) return;
    setSession(TalkSession.place({ id: to.user_id, name: to.name }, refresh));
    router.push('/talk');
  };

  const pickUp = (c: TalkCall) => {
    setSession(TalkSession.pickUp(c, refresh));
    void qc.invalidateQueries({ queryKey: ['incoming-calls'] });
    router.push('/talk');
  };

  return (
    <TalkContext.Provider value={{ session, call, inApp }}>
      {children}
      {incoming && !busy ? <IncomingCall call={incoming} onAccept={() => pickUp(incoming)} /> : null}
    </TalkContext.Provider>
  );
}

/** Someone is calling: ring until they answer, decline, or the caller gives up. */
function IncomingCall({ call, onAccept }: { call: TalkCall; onAccept: () => void }) {
  const t = useT();
  const decline = useDeclineCall();
  useEffect(() => ring(), [call.id]);
  return (
    <Dialog
      visible
      title={t.talk.incomingTitle}
      onClose={() => decline.mutate(call.id)}
      actions={
        <>
          <Button
            label={t.talk.decline}
            icon="call"
            variant="danger"
            onPress={() => decline.mutate(call.id)}
          />
          <Button label={t.talk.accept} icon="call" onPress={onAccept} />
        </>
      }>
      <View style={styles.who}>
        <Text style={styles.name}>{call.caller_name}</Text>
        <Text style={styles.sub}>{t.talk.isCalling}</Text>
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  who: { alignItems: 'center', gap: space.xs, paddingVertical: space.md },
  name: { fontSize: font.title, fontWeight: '700', color: color.text },
  sub: { fontSize: font.body, color: color.textMuted },
});
