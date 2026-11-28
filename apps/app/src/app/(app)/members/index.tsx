import { Empty, Page, Section } from '@sannidhi/ui';
import { MemberCard } from '@/components/member-card';
import { QueryView } from '@/components/query-view';
import { useT } from '@/i18n';
import { useMembers } from '@/lib/queries';

const needsAttention = (status: string | null) => status === 'amber' || status === 'red';

/** Care Lead home: who needs attention first, then everyone else. Alerts have their own page. */
export default function LeadHome() {
  const t = useT();
  const members = useMembers();
  return (
    <QueryView query={members}>
      {(list) => {
        const urgent = list.filter((m) => needsAttention(m.status));
        const others = list.filter((m) => !needsAttention(m.status));
        return (
          <Page
            title={t.lead.title}
            subtitle={
              urgent.length
                ? t.lead.someNeedAttention(urgent.length, list.length)
                : t.lead.allOkay(list.length)
            }>
            {urgent.length ? (
              <Section title={t.lead.needsAttention}>
                {urgent.map((m) => (
                  <MemberCard key={m.id} m={m} />
                ))}
              </Section>
            ) : null}
            <Section title={urgent.length ? t.lead.everyoneElse : t.lead.everyone}>
              {others.length ? (
                others.map((m) => <MemberCard key={m.id} m={m} />)
              ) : (
                <Empty title={t.lead.noOthers} />
              )}
            </Section>
          </Page>
        );
      }}
    </QueryView>
  );
}
