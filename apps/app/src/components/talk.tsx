import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button, color, Dialog, font, space } from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { Contact, TalkCall } from '@/lib/api';
import { useDeclineCall, useIncomingCalls, usePhoneCall } from '@/lib/queries';
import { canTalkInApp } from '@/lib/rtc/peer';
import { type TalkPhase, TalkSession, type TalkState } from '@/lib/rtc/talk';
import { callerTune, cue, ring } from '@/lib/sound';

interface Talk {
  /** The call in progress, if any (it lives here, so it survives moving between pages). */
  session: TalkSession | null;
  /** Call someone: in the app, or on their phone if that is how they are reached. */
  call: (to: Pick<Contact, 'user_id' | 'name' | 'reach_by'>) => void;
  /** Ring the same person again after they did not answer, staying on the call screen. */
  callAgain: () => void;
  /** Whether this device can make in-app calls (web browsers can; Expo Go cannot). */
  inApp: boolean;
}

const TalkContext = createContext<Talk>({
  session: null,
  call: () => {},
  callAgain: () => {},
  inApp: false,
});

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
  // Calls already answered or declined here. The incoming list is cached while a call is on,
  // so without this the call just finished would ring again for a moment once it ends.
  const [handled, setHandled] = useState<number[]>([]);
  const incoming =
    useIncomingCalls(inApp && !busy).data?.find((c) => !handled.includes(c.id)) ?? null;
  const forget = (id: number) => {
    setHandled((h) => [...h, id]);
    qc.setQueryData<TalkCall[]>(['incoming-calls'], (list) => list?.filter((c) => c.id !== id));
  };
  const phone = usePhoneCall();
  // While your call rings on their side, you hear a soft caller tune instead of silence.
  const waiting = state?.phase === 'dialing' || state?.phase === 'ringing';
  useEffect(() => (waiting ? callerTune() : undefined), [waiting]);

  // A short phrase when the call connects, and another when it is over.
  const phase = state?.phase;
  const ended = state?.ended;
  const was = useRef<TalkPhase | undefined>(undefined);
  useEffect(() => {
    const before = was.current;
    was.current = phase;
    if (phase === 'live' && before !== 'live') cue('connected');
    if (phase === 'ended' && before && before !== 'ended' && ended !== 'failed') cue('ended');
  }, [phase, ended]);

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

  const callAgain = () => {
    const other = session?.getState().other;
    if (!other || busy) return;
    setSession(TalkSession.place(other, refresh));
  };

  const pickUp = (c: TalkCall) => {
    forget(c.id);
    setSession(TalkSession.pickUp(c, refresh));
    router.push('/talk');
  };

  return (
    <TalkContext.Provider value={{ session, call, callAgain, inApp }}>
      {children}
      {incoming && !busy ? (
        <IncomingCall
          call={incoming}
          onAccept={() => pickUp(incoming)}
          onDecline={() => forget(incoming.id)}
        />
      ) : null}
    </TalkContext.Provider>
  );
}

/** Someone is calling: ring until they answer, decline, or the caller gives up. */
function IncomingCall({
  call,
  onAccept,
  onDecline,
}: {
  call: TalkCall;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const t = useT();
  const declineCall = useDeclineCall();
  const decline = () => {
    onDecline();
    declineCall.mutate(call.id);
  };
  useEffect(() => ring(), [call.id]);
  // In a background tab, the tab title flashes so the call is noticed.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const title = document.title;
    const flash = t.talk.incomingTab(call.caller_name);
    let on = false;
    const timer = setInterval(() => {
      on = !on;
      document.title = on ? flash : title;
    }, 1000);
    return () => {
      clearInterval(timer);
      document.title = title;
    };
  }, [call.id, call.caller_name, t]);
  return (
    <Dialog
      visible
      title={t.talk.incomingTitle}
      onClose={decline}
      actions={
        <>
          <Button label={t.talk.decline} icon="call" variant="danger" onPress={decline} />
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
