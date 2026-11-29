import { useLocalSearchParams } from 'expo-router';

import { CallsInbox } from '@/components/calls-inbox';
import { MemberSection } from '@/components/member-frame';
import { useT } from '@/i18n';

/** A member's calls: the list beside the open call, searchable and paged. */
export default function MemberCalls() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  return (
    <MemberSection id={id} title={t.member.recentCalls} scroll={false}>
      {(m) => <CallsInbox memberId={m.id} memberName={m.preferred_name || m.name} />}
    </MemberSection>
  );
}
