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

/** Care Circle home: how are my people, and is there anything I should do? */
export default function CircleHome() {
  const t = useT();
  const { user } = useSession();
  const members = useMembers();
  return (
    <Page title={t.circle.greeting(user?.name.split(' ')[0] ?? '')} subtitle={t.circle.subtitle}>
      <QueryView query={members}>
        {(list) => (
          <>
            {list.length > 1 ? <StatusSummary members={list} /> : null}
            <Columns
              main={
                <Section title={t.circle.people}>
                  <View style={{ gap: space.md }}>
                    {list.length ? (
                      list.map((m) => <MemberCard key={m.id} m={m} />)
                    ) : (
                      <Empty title={t.circle.nobody} />
                    )}
                  </View>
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
          </>
        )}
      </QueryView>
    </Page>
  );
}
