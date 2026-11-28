import { Empty, Page, Section } from '@sannidhi/ui';
import { MemberCard } from '@/components/member-card';
import { QueryView } from '@/components/query-view';
import { useMembers } from '@/lib/queries';

const needsAttention = (status: string | null) => status === 'amber' || status === 'red';

/** Care Lead home: who needs attention first, then everyone else. Alerts have their own page. */
export default function LeadHome() {
  const members = useMembers();
  return (
    <QueryView query={members}>
      {(list) => {
        const urgent = list.filter((m) => needsAttention(m.status));
        const others = list.filter((m) => !needsAttention(m.status));
        return (
          <Page
            title="Members"
            subtitle={
              urgent.length
                ? `${urgent.length} of ${list.length} need attention today.`
                : `All ${list.length} members are doing okay.`
            }>
            {urgent.length ? (
              <Section title="Needs attention">
                {urgent.map((m) => (
                  <MemberCard key={m.id} m={m} />
                ))}
              </Section>
            ) : null}
            <Section title={urgent.length ? 'Everyone else' : 'Everyone'}>
              {others.length ? (
                others.map((m) => <MemberCard key={m.id} m={m} />)
              ) : (
                <Empty title="No other members yet." />
              )}
            </Section>
          </Page>
        );
      }}
    </QueryView>
  );
}
