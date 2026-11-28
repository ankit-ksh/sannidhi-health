import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Card, color, font, Small, space } from '@sannidhi/ui';
import { MemberSection } from '@/components/member-frame';
import { useT } from '@/i18n';

/** Who is in this member's Care Circle and what each person may see. */
export default function MemberCircle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const level = t.member.level as Record<string, string>;
  return (
    <MemberSection id={id} title={t.member.careCircle}>
      {(m) => (
        <View style={{ gap: space.md }}>
          {m.circle.map((c) => (
            <Card key={c.user_id} style={styles.person}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{c.name}</Text>
                <Small>{c.relation}</Small>
              </View>
              <Small>{level[c.access_level] ?? c.access_level}</Small>
            </Card>
          ))}
          <Small>
            {t.member.careLead(m.care_lead.name)}
            {m.care_lead.verified ? ` · ${t.common.verified}` : ''}
          </Small>
        </View>
      )}
    </MemberSection>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontSize: font.body, fontWeight: '700', color: color.text },
});
