import { useLocalSearchParams } from 'expo-router';

import { MemberSection } from '@/components/member-frame';
import { Observations } from '@/components/observations';
import { useT } from '@/i18n';

/** Notes from family and the Care Lead. */
export default function MemberNotes() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  return (
    <MemberSection id={id} title={t.member.notes} subtitle={t.member.notesHint}>
      {(m) => <Observations memberId={m.id} canAdd={!!m.permissions.add_observation} />}
    </MemberSection>
  );
}
