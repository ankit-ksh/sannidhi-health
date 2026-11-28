import { router } from 'expo-router';
import { View } from 'react-native';

import { Columns, Empty, Page, Section, space } from '@sannidhi/ui';
import { AlertList } from '@/components/alert-list';
import { MemberCard } from '@/components/member-card';
import { QueryView } from '@/components/query-view';
import { StatusSummary } from '@/components/status-summary';
import { useT } from '@/i18n';
import { useMembers } from '@/lib/queries';
import { useSession } from '@/lib/session';

const needsAttention = (status: string | null) => status === 'amber' || status === 'red';

/** Care Lead home: the overall status, who needs attention today, the newest alerts. */
export default function LeadHome() {
  const t = useT();
  const { user } = useSession();
  const members = useMembers();
  return (
    <Page title={t.home.greeting(user?.name ?? '')} subtitle={t.home.today}>
      <QueryView query={members}>
        {(list) => {
          const urgent = list.filter((m) => needsAttention(m.status));
          return (
            <>
              <StatusSummary members={list} />
              <Columns
                main={
                  <Section
                    title={t.home.attention}
                    action={{
                      label: t.home.seeAllMembers(list.length),
                      onPress: () => router.navigate('/members'),
                    }}>
                    <View style={{ gap: space.md }}>
                      {urgent.length ? (
                        urgent.map((m) => <MemberCard key={m.id} m={m} />)
                      ) : (
                        <Empty title={t.home.allGood} />
                      )}
                    </View>
                  </Section>
                }
                side={
                  <Section
                    title={t.home.latestAlerts}
                    action={{ label: t.home.seeAllAlerts, onPress: () => router.navigate('/alerts') }}>
                    <AlertList emptyText={t.alerts.none} limit={2} />
                  </Section>
                }
              />
            </>
          );
        }}
      </QueryView>
    </Page>
  );
}
