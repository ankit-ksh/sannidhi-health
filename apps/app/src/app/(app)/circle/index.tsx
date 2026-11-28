import { Empty, Page, Section } from '@sannidhi/ui';
import { AlertList } from '@/components/alert-list';
import { MemberCard } from '@/components/member-card';
import { QueryView } from '@/components/query-view';
import { useMembers } from '@/lib/queries';
import { useSession } from '@/lib/session';

/** Care Circle home: how are my people, and is there anything I should do? */
export default function CircleHome() {
  const { user } = useSession();
  const members = useMembers();
  return (
    <Page title={`Hi, ${user?.name.split(' ')[0] ?? ''}`} subtitle="How your people are doing.">
      <QueryView query={members}>
        {(list) => (
          <Section title="Your people">
            {list.length ? (
              list.map((m) => <MemberCard key={m.id} m={m} />)
            ) : (
              <Empty title="No one has added you to their Care Circle yet." />
            )}
          </Section>
        )}
      </QueryView>
      <Section title="Latest alerts" hint="When something changes, you’ll hear it here first.">
        <AlertList emptyText="Nothing to worry about right now." limit={3} />
      </Section>
    </Page>
  );
}
