import { useLocalSearchParams } from 'expo-router';

import { MemberSection } from '@/components/member-frame';
import { PlanEditor } from '@/components/plan-editor';
import { useT } from '@/i18n';

/** When Sannidhi calls this member and what it asks; the Care Lead can change it. */
export default function MemberPlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  return (
    <MemberSection id={id} title={t.member.carePlan} subtitle={t.member.planSummary}>
      {(m) => <PlanEditor memberId={m.id} plan={m.plan} canEdit={!!m.permissions.edit_plan} />}
    </MemberSection>
  );
}
