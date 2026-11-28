import { useState } from 'react';
import { View } from 'react-native';

import {
  Body,
  Button,
  Card,
  Chip,
  ErrorText,
  FieldLabel,
  Row,
  Small,
  space,
  TextField,
} from '@sannidhi/ui';
import { type ParsedPlan, type Plan } from '@/lib/api';
import { useT } from '@/i18n';
import { CALL_LANGUAGES, DAY_KEYS, TOPIC_KEYS, useFormat } from '@/lib/format';
import { useParsePlan, useSavePlan } from '@/lib/queries';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function PlanSummary({ plan }: { plan: Plan }) {
  const t = useT();
  const f = useFormat();
  return (
    <View style={{ gap: space.xs }}>
      <Body>
        {t.plan.when(
          plan.days.map(f.day).join(t.plan.listJoin),
          f.time12(plan.time),
          f.callLanguage(plan.language),
        )}
      </Body>
      <Small>{t.plan.asks(plan.topics.map(f.topic).join(t.plan.listJoin))}</Small>
      {plan.alert_rule ? <Small>{t.plan.rule(plan.alert_rule)}</Small> : null}
    </View>
  );
}

/** Care plan: dictate it (Wispr Flow), turn it into settings, check, save. */
export function PlanEditor({ memberId, plan, canEdit }: { memberId: string; plan: Plan | null; canEdit: boolean }) {
  const t = useT();
  const f = useFormat();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Plan | null>(plan);
  const [dictation, setDictation] = useState('');
  const [error, setError] = useState<string | null>(null);

  const parse = useParsePlan();
  const applyParsed = (p: ParsedPlan) => {
      setDraft((d) => ({
        dictation,
        days: p.days.length ? p.days : (d?.days ?? []),
        time: p.time ?? d?.time ?? '10:00',
        language: p.language ?? d?.language ?? 'hi-IN',
        topics: p.topics.length ? p.topics : (d?.topics ?? []),
        alert_rule: p.alert_rule || d?.alert_rule || '',
      }));
  };

  const save = useSavePlan(memberId);

  if (!editing || !draft) {
    return (
      <Card>
        {plan ? <PlanSummary plan={plan} /> : <Body muted>{t.plan.none}</Body>}
        {canEdit ? (
          <Button
            label={plan ? t.plan.change : t.plan.create}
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

  const toggle = (list: string[], key: string): string[] =>
    list.includes(key) ? list.filter((k) => k !== key) : [...list, key];

  const submit = () => {
    if (!draft.days.length) return setError(t.plan.needDay);
    if (!TIME_RE.test(draft.time)) return setError(t.plan.badTime);
    if (!draft.topics.length) return setError(t.plan.needTopic);
    setError(null);
    save.mutate(
      { ...draft, days: DAY_KEYS.filter((d) => draft.days.includes(d)) },
      { onSuccess: () => setEditing(false) },
    );
  };

  return (
    <Card>
      <FieldLabel>{t.plan.dictate}</FieldLabel>
      <TextField
        accessibilityLabel={t.plan.dictateA11y}
        multiline
        value={dictation}
        onChangeText={setDictation}
        placeholder={t.plan.dictatePlaceholder}
        minHeight={110}
      />
      <Button
        label={t.plan.toSettings}
        variant="secondary"
        disabled={!dictation.trim()}
        loading={parse.isPending}
        onPress={() => parse.mutate(dictation, { onSuccess: applyParsed })}
      />
      <ErrorText>{parse.error?.message}</ErrorText>

      <FieldLabel>{t.plan.days}</FieldLabel>
      <Row>
        {DAY_KEYS.map((d) => (
          <Chip key={d} label={f.day(d)} selected={draft.days.includes(d)}
            onPress={() => setDraft({ ...draft, days: toggle(draft.days, d) })} />
        ))}
      </Row>

      <FieldLabel>{t.plan.time}</FieldLabel>
      <TextField
        accessibilityLabel={t.plan.timeA11y}
        value={draft.time}
        onChangeText={(time) => setDraft({ ...draft, time })}
        style={{ maxWidth: 140 }}
        inputMode="numeric"
      />

      <FieldLabel>{t.plan.language}</FieldLabel>
      <Row>
        {CALL_LANGUAGES.map((code) => (
          <Chip key={code} label={f.callLanguage(code)} selected={draft.language === code}
            onPress={() => setDraft({ ...draft, language: code })} />
        ))}
      </Row>

      <FieldLabel>{t.plan.topics}</FieldLabel>
      <Row>
        {TOPIC_KEYS.map((k) => (
          <Chip key={k} label={f.topic(k)} selected={draft.topics.includes(k)}
            onPress={() => setDraft({ ...draft, topics: toggle(draft.topics, k) })} />
        ))}
      </Row>

      <FieldLabel>{t.plan.alertRule}</FieldLabel>
      <TextField
        accessibilityLabel={t.plan.alertRule}
        value={draft.alert_rule}
        onChangeText={(rule) => setDraft({ ...draft, alert_rule: rule })}
      />

      <ErrorText>{error}</ErrorText>
      <ErrorText>{save.error?.message}</ErrorText>
      <Row>
        <Button label={t.plan.save} onPress={submit} loading={save.isPending} />
        <Button label={t.common.cancel} variant="ghost" onPress={() => setEditing(false)} />
      </Row>
    </Card>
  );
}
