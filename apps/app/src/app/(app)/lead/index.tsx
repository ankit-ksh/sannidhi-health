import { router } from 'expo-router';
import { View } from 'react-native';

import { Columns, Empty, Page, Section, space } from '@sannidhi/ui';
import { AlertList } from '@/components/alert-list';
import { MemberCard } from '@/components/member-card';
import { QueryView } from '@/components/query-view';
import { StatusSummary } from '@/components/status-summary';
import { useT } from '@/i18n';
import { useMembers, useOverview } from '@/lib/queries';
import { useSession } from '@/lib/session';

/**
 * Care Lead home: the overall status, the few people who need attention most, the newest
 * alerts. Everything else is one tap away in Members and Alerts (searchable tables).
 */
export default function LeadHome() {
  const t = useT();
  const { user } = useSession();
  const overview = useOverview();
  const urgent = useMembers({ status: 'red,amber', size: 3 });
  return (
    <Page home title={t.home.greeting(user?.name ?? '')} subtitle={t.home.today}>
      <QueryView query={overview}>
        {(counts) => (
          <>
            <StatusSummary counts={counts} />
            <Columns
              main={
                <Section
                  title={t.home.attention}
                  action={{
                    label: t.home.seeAllMembers(counts.total),
                    onPress: () => router.navigate('/members'),
                  }}>
                  <QueryView query={urgent}>
                    {(page) => (
                      <View style={{ gap: space.md }}>
                        {page.items.length ? (
                          page.items.map((m) => <MemberCard key={m.id} m={m} />)
                        ) : (
                          <Empty title={t.home.allGood} />
                        )}
                      </View>
                    )}
                  </QueryView>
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
        )}
      </QueryView>
    </Page>
  );
}
