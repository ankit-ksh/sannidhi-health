import { router } from 'expo-router';

import { Button, Page } from '@sannidhi/ui';
import { CallsInbox } from '@/components/calls-inbox';
import { useT } from '@/i18n';
import { useMyRecord } from '@/lib/queries';
import { useSession } from '@/lib/session';

/**
 * The Calls tab, like a phone's call log: every call this person can see, newest first.
 * Members also get a button to ring Sannidhi any time.
 */
export default function CallsPage() {
  const t = useT();
  const { user } = useSession();
  const member = user?.role === 'member';
  return (
    <Page
      title={t.calls.title}
      subtitle={member ? t.calls.memberSubtitle : t.calls.subtitle}
      actions={member ? <CallSannidhi /> : undefined}
      scroll={false}>
      <CallsInbox />
    </Page>
  );
}

function CallSannidhi() {
  const t = useT();
  const me = useMyRecord().detail.data;
  if (!me) return null;
  return (
    <Button
      label={t.calls.callSannidhi}
      icon="call"
      onPress={() => router.push({ pathname: '/call', params: { id: me.id } })}
    />
  );
}
