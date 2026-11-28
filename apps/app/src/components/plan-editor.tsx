import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Body, Button, Card, Chip, Row, Small } from '@/components/ui';
import { api, type ParsedPlan, type Plan } from '@/lib/api';
import {
  DAY_KEYS,
  LANGUAGE_LABEL,
  TOPIC_KEYS,
  TOPIC_LABEL,
  dayLabel,
  time12,
} from '@/lib/format';
import { color, font, radius, space } from '@/lib/theme';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function PlanSummary({ plan }: { plan: Plan }) {
  return (
    <View style={{ gap: space.xs }}>
      <Body>
        {plan.days.map(dayLabel).join(', ')} at {time12(plan.time)} in{' '}
        {LANGUAGE_LABEL[plan.language] ?? plan.language}
      </Body>
      <Small>Asks about: {plan.topics.map((t) => TOPIC_LABEL[t] ?? t).join(', ')}</Small>
      {plan.alert_rule ? <Small>Alert rule: {plan.alert_rule}</Small> : null}
    </View>
  );
}

/** Care plan: dictate it (Wispr Flow), turn it into settings, check, save. */
export function PlanEditor({ memberId, plan, canEdit }: { memberId: string; plan: Plan | null; canEdit: boolean }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Plan | null>(plan);
  const [dictation, setDictation] = useState('');
  const [error, setError] = useState<string | null>(null);

  const parse = useMutation({
    mutationFn: (text: string) =>
      api<ParsedPlan>('/api/plan/parse', { method: 'POST', body: JSON.stringify({ dictation: text }) }),
    onSuccess: (p) => {
      setDraft((d) => ({
        dictation,
        days: p.days.length ? p.days : (d?.days ?? []),
        time: p.time ?? d?.time ?? '10:00',
        language: p.language ?? d?.language ?? 'hi-IN',
        topics: p.topics.length ? p.topics : (d?.topics ?? []),
        alert_rule: p.alert_rule || d?.alert_rule || '',
      }));
    },
  });

  const save = useMutation({
    mutationFn: (body: Plan) =>
      api<Plan>(`/api/members/${memberId}/plan`, { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['member', memberId] });
      qc.invalidateQueries({ queryKey: ['members'] });
      setEditing(false);
    },
  });

  if (!editing || !draft) {
    return (
      <Card>
        {plan ? <PlanSummary plan={plan} /> : <Body muted>No care plan yet.</Body>}
        {canEdit ? (
          <Button
            label={plan ? 'Change care plan' : 'Create care plan'}
            variant="secondary"
            onPress={() => {
              setDraft(plan ?? { dictation: '', days: [], time: '10:00', language: 'hi-IN', topics: [], alert_rule: '' });
              setDictation('');
              setError(null);
              setEditing(true);
            }}
          />
        ) : null}
      </Card>
    );
  }

  const toggle = (list: string[], key: string) =>
    list.includes(key) ? list.filter((k) => k !== key) : [...list, key];

  const submit = () => {
    if (!draft.days.length) return setError('Pick at least one day.');
    if (!TIME_RE.test(draft.time)) return setError('Time must look like 20:00.');
    if (!draft.topics.length) return setError('Pick at least one thing to ask about.');
    setError(null);
    save.mutate({ ...draft, days: DAY_KEYS.filter((d) => draft.days.includes(d)) });
  };

  return (
    <Card>
      <Text style={styles.label}>Say the plan (dictate with Wispr Flow)</Text>
      <TextInput
        accessibilityLabel="Care plan dictation"
        multiline
        value={dictation}
        onChangeText={setDictation}
        placeholder='e.g. "Call Monday and Thursday 8 pm in Hindi, ask sleep, medicines, mood; alert his mother if mood stays low across two calls."'
        placeholderTextColor={color.textMuted}
        style={[styles.input, { minHeight: 110 }]}
      />
      <Button
        label="Turn into settings"
        variant="secondary"
        disabled={!dictation.trim()}
        loading={parse.isPending}
        onPress={() => parse.mutate(dictation)}
      />
      {parse.isError ? <Small style={{ color: color.danger }}>{parse.error.message}</Small> : null}

      <Text style={styles.label}>Days</Text>
      <Row>
        {DAY_KEYS.map((d) => (
          <Chip key={d} label={dayLabel(d)} selected={draft.days.includes(d)}
            onPress={() => setDraft({ ...draft, days: toggle(draft.days, d) })} />
        ))}
      </Row>

      <Text style={styles.label}>Time (24-hour)</Text>
      <TextInput
        accessibilityLabel="Call time, 24-hour"
        value={draft.time}
        onChangeText={(t) => setDraft({ ...draft, time: t })}
        style={[styles.input, { maxWidth: 140 }]}
        inputMode="numeric"
      />

      <Text style={styles.label}>Language</Text>
      <Row>
        {Object.entries(LANGUAGE_LABEL).map(([code, name]) => (
          <Chip key={code} label={name} selected={draft.language === code}
            onPress={() => setDraft({ ...draft, language: code })} />
        ))}
      </Row>

      <Text style={styles.label}>Ask about</Text>
      <Row>
        {TOPIC_KEYS.map((t) => (
          <Chip key={t} label={TOPIC_LABEL[t]} selected={draft.topics.includes(t)}
            onPress={() => setDraft({ ...draft, topics: toggle(draft.topics, t) })} />
        ))}
      </Row>

      <Text style={styles.label}>Alert rule</Text>
      <TextInput
        accessibilityLabel="Alert rule"
        value={draft.alert_rule}
        onChangeText={(t) => setDraft({ ...draft, alert_rule: t })}
        style={styles.input}
      />

      {error ? <Small style={{ color: color.danger }}>{error}</Small> : null}
      {save.isError ? <Small style={{ color: color.danger }}>{save.error.message}</Small> : null}
      <Row>
        <Button label="Save plan" onPress={submit} loading={save.isPending} />
        <Button label="Cancel" variant="ghost" onPress={() => setEditing(false)} />
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: font.small, fontWeight: '700', color: color.text, marginTop: space.sm },
  input: {
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    padding: space.md,
    fontSize: font.body,
    color: color.text,
    backgroundColor: color.surface,
    textAlignVertical: 'top',
  },
});
