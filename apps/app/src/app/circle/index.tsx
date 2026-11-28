import { useQuery } from '@tanstack/react-query';
import { Redirect, Stack } from 'expo-router';
import { View } from 'react-native';

import { AlertList } from '@/components/alert-list';
import { SwitchUser } from '@/components/header-user';
import { MemberCard } from '@/components/member-card';
import { Body, Empty, ErrorState, H2, Loading, Screen } from '@/components/ui';
import { api, type MemberSummary } from '@/lib/api';
import { useSession } from '@/lib/session';
import { space } from '@/lib/theme';

/** Care Circle home: how are my people, and is there anything I should do? */
export default function CircleHome() {
  const { user } = useSession();
  const members = useQuery({
    queryKey: ['members'],
    queryFn: () => api<MemberSummary[]>('/api/members'),
    enabled: !!user,
  });
  if (!user) return <Redirect href="/" />;

  return (
    <Screen>
      <Stack.Screen options={{ title: `Hi, ${user.name.split(' ')[0]}`, headerRight: () => <SwitchUser /> }} />
      {members.isPending ? <Loading /> : null}
      {members.isError ? <ErrorState message={members.error.message} onRetry={members.refetch} /> : null}

      {members.data ? (
        <>
          <View style={{ gap: space.md }}>
            <H2>Your people</H2>
            {members.data.length ? (
              members.data.map((m) => <MemberCard key={m.id} m={m} />)
            ) : (
              <Empty title="No one has added you to their Care Circle yet." />
            )}
          </View>
          <View style={{ gap: space.md }}>
            <H2>Alerts</H2>
            <Body muted>When something changes, you’ll hear it here first.</Body>
            <AlertList emptyText="Nothing to worry about right now." />
          </View>
        </>
      ) : null}
    </Screen>
  );
}
