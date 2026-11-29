import { useLocalSearchParams } from 'expo-router';

import { MemberSection } from '@/components/member-frame';
import { PlanEditor } from '@/components/plan-editor';
import { useT } from '@/i18n';
import { useSession } from '@/lib/session';

/** When Sannidhi calls this member and what it asks; the Care Lead can change it. */
export default function MemberPlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const { user } = useSession();
  return (
    <MemberSection id={id} title={t.member.carePlan} subtitle={t.member.planSummary}>
      {(m) => (
        <PlanEditor
          memberId={m.id}
          plan={m.plan}
          canEdit={!!m.permissions.edit_plan}
          // Only the Care Lead decides who may call them.
          callers={
            user?.id === m.care_lead.id
              ? [
                  ...(m.user_id
                    ? [{ user_id: m.user_id, name: m.name, relation: t.plan.theMember }]
                    : []),
                  ...m.circle.map((c) => ({
                    user_id: c.user_id,
                    name: c.name,
                    relation: c.relation,
                  })),
                ]
              : undefined
          }
        />
      )}
    </MemberSection>
  );
}
