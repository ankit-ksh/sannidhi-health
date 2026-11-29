import { router } from 'expo-router';
import { View } from 'react-native';

import { Columns, Empty, Page, Pager, Section, space } from '@sannidhi/ui';
import { AlertList } from '@/components/alert-list';
import { MemberCard } from '@/components/member-card';
import { QueryView } from '@/components/query-view';
import { StatusSummary } from '@/components/status-summary';
import { useT } from '@/i18n';
import { useMembers, useOverview } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { useListState } from '@/lib/use-list';

/** Care Circle home: how are my people, and is there anything I should do? */
export default function CircleHome() {
  const t = useT();
  const { user } = useSession();
  const overview = useOverview();
  const list = useListState({ size: 4 });
  const members = useMembers(list.params);
  return (
    <Page home title={t.circle.greeting(user?.name.split(' ')[0] ?? '')} subtitle={t.circle.subtitle}>
      {overview.data && overview.data.total > 1 ? <StatusSummary counts={overview.data} /> : null}
      <Columns
        main={
          <Section title={t.circle.people}>
            <QueryView query={members}>
              {(page) => (
                <View style={{ gap: space.md }}>
                  {page.items.length ? (
                    page.items.map((m) => <MemberCard key={m.id} m={m} />)
                  ) : (
                    <Empty title={t.circle.nobody} />
                  )}
                  <Pager page={list.page} size={list.size} total={page.total} onPage={list.setPage} />
                </View>
              )}
            </QueryView>
          </Section>
        }
        side={
          <Section
            title={t.circle.latestAlerts}
            hint={t.circle.latestHint}
            action={{ label: t.home.seeAllAlerts, onPress: () => router.navigate('/alerts') }}>
            <AlertList emptyText={t.circle.nothing} limit={2} />
          </Section>
        }
      />
    </Page>
  );
}
