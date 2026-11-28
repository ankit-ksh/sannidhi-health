import { useLocalSearchParams } from 'expo-router';

import { AlertsTable } from '@/components/alerts-table';
import { MemberSection } from '@/components/member-frame';
import { useT } from '@/i18n';

/** This member's alerts; opening one marks it seen. */
export default function MemberAlerts() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  return (
    <MemberSection id={id} title={t.member.alerts}>
      {(m) => <AlertsTable memberId={m.id} />}
    </MemberSection>
  );
}
