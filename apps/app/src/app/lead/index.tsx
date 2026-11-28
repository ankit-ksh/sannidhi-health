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

/** Care Lead home: who needs attention first, then everyone else. */
export default function LeadHome() {
  const { user } = useSession();
  const members = useQuery({
    queryKey: ['members'],
    queryFn: () => api<MemberSummary[]>('/api/members'),
    enabled: !!user,
  });
  if (!user) return <Redirect href="/" />;

  const needsAttention = members.data?.filter((m) => m.status === 'amber' || m.status === 'red');
  const others = members.data?.filter((m) => m.status !== 'amber' && m.status !== 'red');

  return (
    <Screen>
      <Stack.Screen options={{ title: user.name, headerRight: () => <SwitchUser /> }} />
      {members.isPending ? <Loading /> : null}
      {members.isError ? (
        <ErrorState message={members.error.message} onRetry={members.refetch} />
      ) : null}

      {members.data ? (
        <>
          <Body muted>
            {needsAttention?.length
              ? `${needsAttention.length} of ${members.data.length} members need attention.`
              : `All ${members.data.length} members are doing okay.`}
          </Body>

          {needsAttention?.length ? (
            <View style={{ gap: space.md }}>
              <H2>Needs attention</H2>
              {needsAttention.map((m) => (
                <MemberCard key={m.id} m={m} />
              ))}
            </View>
          ) : null}

          <View style={{ gap: space.md }}>
            <H2>Alerts</H2>
            <AlertList emptyText="No alerts right now." />
          </View>

          <View style={{ gap: space.md }}>
            <H2>Everyone else</H2>
            {others?.length ? (
              others.map((m) => <MemberCard key={m.id} m={m} />)
            ) : (
              <Empty title="No other members yet." />
            )}
          </View>
        </>
      ) : null}
    </Screen>
  );
}
