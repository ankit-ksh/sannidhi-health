import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Page, space } from '@sannidhi/ui';
import { CallLog, NewCall } from '@/components/call-log';
import { useT } from '@/i18n';
import { useMyRecord } from '@/lib/queries';
import { useSession } from '@/lib/session';

/**
 * The Calls tab, like a phone's: only the calls you were on. New call reaches the people
 * around the same member (in the app, or on their phone); members can also ring Sannidhi.
 */
export default function CallsPage() {
  const t = useT();
  const { user } = useSession();
  const [picking, setPicking] = useState(false);
  const member = user?.role === 'member';
  return (
    <Page
      title={t.calls.title}
      subtitle={t.talk.subtitle}
      scroll={false}
      actions={
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {member ? <CallSannidhi /> : null}
          <Button
            label={t.talk.newCall}
            icon="call-outline"
            variant={member ? 'secondary' : 'primary'}
            onPress={() => setPicking(true)}
          />
        </View>
      }>
      <CallLog />
      {picking ? <NewCall onClose={() => setPicking(false)} /> : null}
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
