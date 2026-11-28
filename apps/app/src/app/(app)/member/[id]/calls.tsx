import { useLocalSearchParams } from 'expo-router';

import { CallList } from '@/components/call-list';
import { MemberSection } from '@/components/member-frame';
import { QueryView } from '@/components/query-view';
import { useT } from '@/i18n';
import { useMemberCalls } from '@/lib/queries';

/** A member's calls in the last 30 days, newest first. */
export default function MemberCalls() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const calls = useMemberCalls(id);
  return (
    <MemberSection id={id} title={t.member.recentCalls}>
      {() => (
        <QueryView query={calls} loadingLabel={t.member.loadingCalls}>
          {(list) => <CallList calls={list} />}
        </QueryView>
      )}
    </MemberSection>
  );
}
