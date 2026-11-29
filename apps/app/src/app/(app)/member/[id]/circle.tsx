import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  CellText,
  color,
  Columns,
  DataTable,
  Dialog,
  ErrorState,
  ErrorText,
  FieldLabel,
  font,
  FormActions,
  Icon,
  ListToolbar,
  Menu,
  SearchField,
  Section,
  Segmented,
  Small,
  space,
  type TableColumn,
  TextField,
  useConfirm,
} from '@sannidhi/ui';
import { MemberSection } from '@/components/member-frame';
import { useT } from '@/i18n';
import type { AccessLevel, CirclePerson, MemberDetail } from '@/lib/api';
import { useCircle, useCirclePeople } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { useListState } from '@/lib/use-list';

const LEVELS: AccessLevel[] = ['alerts', 'updates', 'primary'];

/**
 * Who looks after this member and what each person sees, as a searchable table. The Care
 * Lead and lead caretakers also get an Add form and a "⋯" menu per person: change,
 * make lead caretaker, remove.
 */
export default function MemberCircle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  return (
    <MemberSection id={id} title={t.member.careCircle} subtitle={t.circleManage.subtitle}>
      {(m) =>
        m.permissions.manage_circle ? (
          <Columns main={<CircleTable m={m} manage />} side={<AddPerson memberId={m.id} />} />
        ) : (
          <CircleTable m={m} />
        )
      }
    </MemberSection>
  );
}

function CircleTable({ m, manage }: { m: MemberDetail; manage?: boolean }) {
  const t = useT();
  const c = t.circleManage;
  const { user } = useSession();
  const list = useListState({ size: 8 });
  const people = useCirclePeople(m.id, list.params);
  const circle = useCircle(m.id);
  const { confirm, dialog } = useConfirm();
  const [editing, setEditing] = useState<CirclePerson | null>(null);
  const error = circle.change.error?.message ?? circle.remove.error?.message;

  const menu = (p: CirclePerson) => (
    <Menu
      label={c.actions(p.name)}
      items={[
        { label: c.change, icon: 'create-outline', onPress: () => setEditing(p) },
        ...(p.access_level === 'primary'
          ? []
          : [
              {
                label: c.makeLead,
                icon: 'star-outline' as const,
                onPress: () =>
                  confirm(
                    c.confirmLead(p.name),
                    c.makeLead,
                    () => circle.change.mutate({ userId: p.user_id, access_level: 'primary' }),
                    { message: c.leadDetail },
                  ),
              },
            ]),
        {
          label: c.remove,
          icon: 'trash-outline',
          danger: true,
          onPress: () =>
            confirm(c.confirmRemove(p.name), c.remove, () => circle.remove.mutate(p.user_id), {
              message: c.removeDetail,
              danger: true,
            }),
        },
      ]}
    />
  );

  const columns: TableColumn<CirclePerson>[] = [
    {
      id: 'name',
      header: c.name,
      flex: 1.6,
      cell: (p) => <Name p={p} me={p.user_id === user?.id} />,
    },
    {
      id: 'relation',
      header: c.relation,
      flex: 1.2,
      cell: (p) => <CellText muted>{p.relation}</CellText>,
    },
    { id: 'access', header: c.access, flex: 1.4, cell: (p) => <Level p={p} /> },
    ...(manage ? [{ id: 'menu', header: '', flex: 0.4, align: 'right' as const, cell: menu }] : []),
  ];

  const data = people.data;
  return (
    <View style={{ gap: space.md }}>
      {manage ? <Small>{c.manageHint}</Small> : null}
      {data && (data.total > list.size || list.search) ? (
        <ListToolbar>
          <SearchField value={list.search} onChange={list.setSearch} placeholder={c.search} />
        </ListToolbar>
      ) : null}
      {people.isError ? (
        <ErrorState onRetry={() => void people.refetch()} />
      ) : (
        <DataTable
          rows={data?.items ?? []}
          total={data?.total ?? 0}
          page={list.page}
          size={list.size}
          onPage={list.setPage}
          columns={columns}
          rowId={(p) => p.user_id}
          busy={people.isFetching}
          emptyText={list.search ? undefined : c.empty}
          compact={(p) => (
            <View style={styles.compact}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Name p={p} me={p.user_id === user?.id} />
                <Small>{p.relation}</Small>
                <Level p={p} />
              </View>
              {manage ? menu(p) : null}
            </View>
          )}
        />
      )}
      <ErrorText>{error}</ErrorText>
      <Small>
        {t.member.careLead(m.care_lead.name)}
        {m.care_lead.verified ? ` · ${t.common.verified}` : ''}
      </Small>
      {dialog}
      {editing ? (
        <ChangePerson memberId={m.id} person={editing} onClose={() => setEditing(null)} />
      ) : null}
    </View>
  );
}

/** Change how someone is related and what they see, in the design-system dialog. */
function ChangePerson({
  memberId,
  person,
  onClose,
}: {
  memberId: string;
  person: CirclePerson;
  onClose: () => void;
}) {
  const t = useT();
  const c = t.circleManage;
  const { change } = useCircle(memberId);
  const [relation, setRelation] = useState(person.relation);
  const [level, setLevel] = useState<AccessLevel>(person.access_level);

  return (
    <Dialog
      visible
      title={c.changeTitle(person.name)}
      onClose={onClose}
      actions={
        <>
          <Button label={t.common.cancel} variant="ghost" onPress={onClose} />
          <Button
            label={c.save}
            icon="checkmark"
            loading={change.isPending}
            disabled={!relation.trim()}
            onPress={() =>
              change.mutate(
                { userId: person.user_id, relation: relation.trim(), access_level: level },
                { onSuccess: onClose },
              )
            }
          />
        </>
      }>
      <View style={styles.field}>
        <FieldLabel>{c.relation}</FieldLabel>
        <TextField accessibilityLabel={c.relation} value={relation} onChangeText={setRelation} />
      </View>
      <View style={styles.field}>
        <FieldLabel>{c.access}</FieldLabel>
        <Segmented
          label={c.access}
          value={level}
          onChange={setLevel}
          options={LEVELS.map((l) => ({ value: l, label: t.member.level[l] }))}
        />
        <Small>{c.levelHint[level]}</Small>
      </View>
      <ErrorText>{change.error?.message}</ErrorText>
    </Dialog>
  );
}

function AddPerson({ memberId }: { memberId: string }) {
  const t = useT();
  const c = t.circleManage;
  const { add } = useCircle(memberId);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [level, setLevel] = useState<AccessLevel>('alerts');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!name.trim() || !relation.trim()) {
      setError(c.needBoth);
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
    <Section title={c.addTitle}>
      <Card style={{ gap: space.md }}>
        <View style={styles.field}>
          <FieldLabel>{c.name}</FieldLabel>
          <TextField
            accessibilityLabel={c.name}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setError(null);
            }}
            placeholder={c.namePlaceholder}
          />
        </View>
        <View style={styles.field}>
          <FieldLabel>{c.relation}</FieldLabel>
          <TextField
            accessibilityLabel={c.relation}
            value={relation}
            onChangeText={(v) => {
              setRelation(v);
              setError(null);
            }}
            placeholder={c.relationPlaceholder}
          />
        </View>
        <View style={styles.field}>
          <FieldLabel>{c.access}</FieldLabel>
          <Segmented
            label={c.access}
            value={level}
            onChange={setLevel}
            options={LEVELS.map((l) => ({ value: l, label: t.member.level[l] }))}
          />
          <Small>{c.levelHint[level]}</Small>
        </View>
        <ErrorText>{error ?? add.error?.message}</ErrorText>
        <FormActions>
          <Button
            label={c.add}
            icon="person-add-outline"
            loading={add.isPending}
            onPress={submit}
          />
        </FormActions>
      </Card>
    </Section>
  );
}

function Name({ p, me }: { p: CirclePerson; me?: boolean }) {
  const t = useT();
  return (
    <Text style={styles.name} numberOfLines={1}>
      {p.name}
      {me ? <Text style={styles.you}>{`  ${t.circleManage.you}`}</Text> : null}
    </Text>
  );
}

function Level({ p }: { p: CirclePerson }) {
  const t = useT();
  const lead = p.access_level === 'primary';
  return (
    <View style={styles.level}>
      {lead ? <Icon name="star" size={14} color={color.primary} /> : null}
      <Text style={[styles.levelText, lead && { color: color.primary }]}>
        {t.member.level[p.access_level]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  compact: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontSize: font.body, fontWeight: '700', color: color.text },
  you: { fontSize: font.small, fontWeight: '400', color: color.textMuted },
  level: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  levelText: { fontSize: font.small, fontWeight: '600', color: color.textMuted },
  field: { gap: space.xs },
});
