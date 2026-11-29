import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  color,
  Columns,
  ErrorText,
  FieldLabel,
  font,
  FormActions,
  Icon,
  Section,
  Segmented,
  Small,
  space,
  TextField,
  useConfirm,
} from '@sannidhi/ui';
import { MemberSection } from '@/components/member-frame';
import { useT } from '@/i18n';
import type { AccessLevel, CirclePerson, MemberDetail } from '@/lib/api';
import { useCircle } from '@/lib/queries';
import { useSession } from '@/lib/session';

const LEVELS: AccessLevel[] = ['alerts', 'updates', 'primary'];

/**
 * Who looks after this member and what each person sees. The Care Lead and the lead
 * caretaker can add and remove people, change what they see, and hand over the lead role.
 */
export default function MemberCircle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  return (
    <MemberSection id={id} title={t.member.careCircle} subtitle={t.circleManage.subtitle}>
      {(m) => (m.permissions.manage_circle ? <ManageCircle m={m} /> : <ViewCircle m={m} />)}
    </MemberSection>
  );
}

/** Read-only: family without the lead role, and the member themself. */
function ViewCircle({ m }: { m: MemberDetail }) {
  const t = useT();
  return (
    <View style={{ gap: space.md }}>
      {m.circle.length ? (
        leadFirst(m.circle).map((c) => (
          <Card key={c.user_id} style={styles.person}>
            <PersonHead c={c} />
          </Card>
        ))
      ) : (
        <Small>{t.circleManage.empty}</Small>
      )}
      <CareLeadLine m={m} />
    </View>
  );
}

function ManageCircle({ m }: { m: MemberDetail }) {
  const t = useT();
  const { user } = useSession();
  const circle = useCircle(m.id);
  const confirm = useConfirm();
  const busy = circle.change.isPending || circle.remove.isPending;
  const error = circle.change.error?.message ?? circle.remove.error?.message;

  return (
    <Columns
      main={
        <View style={{ gap: space.md }}>
          <Small>{t.circleManage.manageHint}</Small>
          {m.circle.length ? null : <Small>{t.circleManage.empty}</Small>}
          {leadFirst(m.circle).map((c) => {
            const me = c.user_id === user?.id;
            const lead = c.access_level === 'primary';
            return (
              <Card key={c.user_id} style={{ gap: space.md }}>
                <View style={styles.person}>
                  <PersonHead c={c} me={me} hideLevel={!lead} />
                </View>
                {lead ? (
                  me ? <Small>{t.circleManage.handOver}</Small> : null
                ) : (
                  <>
                    <Segmented
                      label={`${t.circleManage.access}: ${c.name}`}
                      value={c.access_level}
                      onChange={(level) =>
                        circle.change.mutate({ userId: c.user_id, access_level: level })
                      }
                      options={(['alerts', 'updates'] as AccessLevel[]).map((l) => ({
                        value: l,
                        label: t.member.level[l],
                      }))}
                    />
                    <FormActions>
                      <Button
                        label={t.circleManage.remove}
                        variant="ghost"
                        disabled={busy}
                        onPress={() =>
                          confirm(t.circleManage.confirmRemove(c.name), t.circleManage.remove, () =>
                            circle.remove.mutate(c.user_id),
                          )
                        }
                      />
                      <Button
                        label={t.circleManage.makeLead}
                        variant="secondary"
                        disabled={busy}
                        onPress={() =>
                          confirm(t.circleManage.confirmLead(c.name), t.circleManage.makeLead, () =>
                            circle.change.mutate({ userId: c.user_id, access_level: 'primary' }),
                          )
                        }
                      />
                    </FormActions>
                  </>
                )}
              </Card>
            );
          })}
          <ErrorText>{error}</ErrorText>
          <CareLeadLine m={m} />
        </View>
      }
      side={<AddPerson memberId={m.id} />}
    />
  );
}

function AddPerson({ memberId }: { memberId: string }) {
  const t = useT();
  const { add } = useCircle(memberId);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [level, setLevel] = useState<AccessLevel>('alerts');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!name.trim() || !relation.trim()) {
      setError(t.circleManage.needBoth);
      return;
    }
    add.mutate(
      { name: name.trim(), relation: relation.trim(), access_level: level },
      {
        onSuccess: () => {
          setName('');
          setRelation('');
          setLevel('alerts');
        },
      },
    );
  };

  return (
    <Section title={t.circleManage.addTitle}>
      <Card style={{ gap: space.md }}>
        <View style={styles.field}>
          <FieldLabel>{t.circleManage.name}</FieldLabel>
          <TextField
            accessibilityLabel={t.circleManage.name}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setError(null);
            }}
            placeholder={t.circleManage.namePlaceholder}
          />
        </View>
        <View style={styles.field}>
          <FieldLabel>{t.circleManage.relation}</FieldLabel>
          <TextField
            accessibilityLabel={t.circleManage.relation}
            value={relation}
            onChangeText={(v) => {
              setRelation(v);
              setError(null);
            }}
            placeholder={t.circleManage.relationPlaceholder}
          />
        </View>
        <View style={styles.field}>
          <FieldLabel>{t.circleManage.access}</FieldLabel>
          <Segmented
            label={t.circleManage.access}
            value={level}
            onChange={setLevel}
            options={LEVELS.map((l) => ({ value: l, label: t.member.level[l] }))}
          />
          <Small>{t.circleManage.levelHint[level]}</Small>
        </View>
        <ErrorText>{error ?? add.error?.message}</ErrorText>
        <FormActions>
          <Button label={t.circleManage.add} loading={add.isPending} onPress={submit} />
        </FormActions>
      </Card>
    </Section>
  );
}

/** The lead caretaker first, then everyone else as added. */
function leadFirst(people: CirclePerson[]) {
  return [...people].sort(
    (a, b) => Number(b.access_level === 'primary') - Number(a.access_level === 'primary'),
  );
}

function PersonHead({
  c,
  me,
  hideLevel,
}: {
  c: CirclePerson;
  me?: boolean;
  hideLevel?: boolean; // when a level switch right below already shows it
}) {
  const t = useT();
  const lead = c.access_level === 'primary';
  return (
    <>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={styles.name}>
          {c.name}
          {me ? <Text style={styles.you}>{`  ${t.circleManage.you}`}</Text> : null}
        </Text>
        <Small>{c.relation}</Small>
      </View>
      {hideLevel ? null : (
        <View style={styles.level}>
          {lead ? <Icon name="star" size={14} color={color.primary} /> : null}
          <Text style={[styles.levelText, lead && { color: color.primary }]}>
            {t.member.level[c.access_level]}
          </Text>
        </View>
      )}
    </>
  );
}

function CareLeadLine({ m }: { m: MemberDetail }) {
  const t = useT();
  return (
    <Small>
      {t.member.careLead(m.care_lead.name)}
      {m.care_lead.verified ? ` · ${t.common.verified}` : ''}
    </Small>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontSize: font.body, fontWeight: '700', color: color.text },
  you: { fontSize: font.small, fontWeight: '400', color: color.textMuted },
  level: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  levelText: { fontSize: font.small, fontWeight: '600', color: color.textMuted },
  field: { gap: space.xs },
});
