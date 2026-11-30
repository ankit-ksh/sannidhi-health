import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, color, Dialog, font, Logo, space } from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { DueRing } from '@/lib/api';
import { useDueRing, useRingReply } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { ring } from '@/lib/sound';

/**
 * At the care plan's time, Sannidhi rings the member: "Sannidhi is calling", Answer or
 * Decline, like any incoming call. Answering opens the check-in, which starts at once.
 * Not answered within a few minutes, the server records it as missed.
 */
export function ScheduledRing() {
  const { user } = useSession();
  const pathname = usePathname();
  // Not while they are already on a call with Sannidhi or with someone.
  const free = pathname !== '/call' && pathname !== '/talk';
  const due = useDueRing(user?.role === 'member' && free).data ?? null;
  // Handled here already (the list may still hold it for a moment).
  const [done, setDone] = useState<number[]>([]);
  if (!due || !free || done.includes(due.id)) return null;
  return <Ringing due={due} onDone={() => setDone((d) => [...d, due.id])} />;
}

function Ringing({ due, onDone }: { due: DueRing; onDone: () => void }) {
  const t = useT();
  const reply = useRingReply();
  useEffect(() => ring(), [due.id]);
  // In a background tab, the tab title flashes so the call is noticed.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const title = document.title;
    const flash = t.talk.incomingTab(t.call.sannidhi);
    let on = false;
    const timer = setInterval(() => {
      on = !on;
      document.title = on ? flash : title;
    }, 1000);
    return () => {
      clearInterval(timer);
      document.title = title;
    };
  }, [due.id, t]);

  const decline = () => {
    onDone();
    reply.mutate({ id: due.id, reply: 'decline' });
  };
  const answer = () => {
    onDone();
    reply.mutate({ id: due.id, reply: 'answer' });
    router.push({ pathname: '/call', params: { id: due.member_id, scheduled: '1' } });
  };

  return (
    <Dialog
      visible
      title={t.schedule.title}
      onClose={decline}
      actions={
        <>
          <Button label={t.talk.decline} icon="call" variant="danger" onPress={decline} />
          <Button label={t.talk.accept} icon="call" onPress={answer} />
        </>
      }>
      <View style={styles.who}>
        <Logo size={56} />
        <Text style={styles.name}>{t.call.sannidhi}</Text>
        <Text style={styles.sub}>{t.schedule.calling}</Text>
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  who: { alignItems: 'center', gap: space.xs, paddingVertical: space.md },
  name: { fontSize: font.title, fontWeight: '700', color: color.text },
  sub: { fontSize: font.body, color: color.textMuted, textAlign: 'center' },
});
