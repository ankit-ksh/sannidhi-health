import { Empty, Page, Section } from '@sannidhi/ui';
import { AlertList } from '@/components/alert-list';
import { MemberCard } from '@/components/member-card';
import { QueryView } from '@/components/query-view';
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
          <Section title={t.circle.people}>
            {list.length ? (
              list.map((m) => <MemberCard key={m.id} m={m} />)
            ) : (
              <Empty title={t.circle.nobody} />
            )}
          </Section>
        )}
      </QueryView>
      <Section title={t.circle.latestAlerts} hint={t.circle.latestHint}>
        <AlertList emptyText={t.circle.nothing} limit={3} />
      </Section>
    </Page>
  );
}
