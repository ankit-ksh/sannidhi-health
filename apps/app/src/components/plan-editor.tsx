import { useState } from 'react';
import { View } from 'react-native';

import {
  Body,
  Button,
  Card,
  Chip,
  Columns,
  ErrorText,
  FieldLabel,
  Row,
  Small,
  space,
  TextField,
  FormActions,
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

const EMPTY: Plan = { dictation: '', days: [], time: '10:00', language: 'hi-IN', topics: [], alert_rule: '' };

const same = (a: Plan, b: Plan) =>
  a.time === b.time &&
  a.language === b.language &&
  a.alert_rule === b.alert_rule &&
  [...a.days].sort().join() === [...b.days].sort().join() &&
  [...a.topics].sort().join() === [...b.topics].sort().join();

/**
 * The care plan itself, ready to edit: change any field and Save. Saying the changes
 * (Wispr Flow) is an optional shortcut beside it. People without edit rights see a summary.
 */
export function PlanEditor({ memberId, plan, canEdit }: { memberId: string; plan: Plan | null; canEdit: boolean }) {
  const t = useT();
  const f = useFormat();
  const base = plan ?? EMPTY;
  const [draft, setDraft] = useState<Plan>(base);
  const [dictation, setDictation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const parse = useParsePlan();
  const save = useSavePlan(memberId);

  if (!canEdit) {
    return <Card>{plan ? <PlanSummary plan={plan} /> : <Body muted>{t.plan.none}</Body>}</Card>;
  }

  const dirty = !same(draft, base);
  const change = (next: Plan) => {
    setDraft(next);
    setSaved(false);
    setError(null);
  };
  const applyParsed = (p: ParsedPlan) =>
    change({
      dictation,
      days: p.days.length ? p.days : draft.days,
      time: p.time ?? draft.time,
      language: p.language ?? draft.language,
      topics: p.topics.length ? p.topics : draft.topics,
      alert_rule: p.alert_rule || draft.alert_rule,
    });
  const toggle = (list: string[], key: string): string[] =>
    list.includes(key) ? list.filter((k) => k !== key) : [...list, key];

  const submit = () => {
    if (!draft.days.length) return setError(t.plan.needDay);
    if (!TIME_RE.test(draft.time)) return setError(t.plan.badTime);
    if (!draft.topics.length) return setError(t.plan.needTopic);
    setError(null);
    save.mutate(
      { ...draft, days: DAY_KEYS.filter((d) => draft.days.includes(d)) },
      { onSuccess: () => setSaved(true) },
    );
  };

  return (
    <Columns
      main={
        <Card style={{ gap: space.sm }}>
          <FieldLabel>{t.plan.days}</FieldLabel>
          <Row>
            {DAY_KEYS.map((d) => (
              <Chip key={d} label={f.day(d)} selected={draft.days.includes(d)}
                onPress={() => change({ ...draft, days: toggle(draft.days, d) })} />
            ))}
          </Row>

          <FieldLabel>{t.plan.time}</FieldLabel>
          <TextField
            accessibilityLabel={t.plan.timeA11y}
            value={draft.time}
            onChangeText={(time) => change({ ...draft, time })}
            style={{ maxWidth: 140 }}
            inputMode="numeric"
          />
          {TIME_RE.test(draft.time) ? <Small>{t.plan.timeIs(f.time12(draft.time))}</Small> : null}

          <FieldLabel>{t.plan.language}</FieldLabel>
          <Row>
            {CALL_LANGUAGES.map((code) => (
              <Chip key={code} single label={f.callLanguage(code)} selected={draft.language === code}
                onPress={() => change({ ...draft, language: code })} />
            ))}
          </Row>

          <FieldLabel>{t.plan.topics}</FieldLabel>
          <Row>
            {TOPIC_KEYS.map((k) => (
              <Chip key={k} label={f.topic(k)} selected={draft.topics.includes(k)}
                onPress={() => change({ ...draft, topics: toggle(draft.topics, k) })} />
            ))}
          </Row>

          <FieldLabel>{t.plan.alertRule}</FieldLabel>
          <TextField
            accessibilityLabel={t.plan.alertRule}
            value={draft.alert_rule}
            onChangeText={(rule) => change({ ...draft, alert_rule: rule })}
          />

          <ErrorText>{error ?? save.error?.message}</ErrorText>
          <View style={{ marginTop: space.sm }}>
            <FormActions>
              {saved && !dirty ? <Small>{t.plan.saved}</Small> : dirty ? <Small>{t.plan.unsaved}</Small> : null}
              {dirty ? (
                <Button label={t.plan.reset} variant="ghost" onPress={() => change(base)} />
              ) : null}
              <Button label={t.plan.save} onPress={submit} loading={save.isPending} disabled={!dirty && !!plan} />
            </FormActions>
          </View>
        </Card>
      }
      side={
        <Card style={{ gap: space.sm }}>
          <FieldLabel>{t.plan.dictateTitle}</FieldLabel>
          <Small>{t.plan.dictateHint}</Small>
          <TextField
            accessibilityLabel={t.plan.dictateA11y}
            multiline
            value={dictation}
            onChangeText={setDictation}
            placeholder={t.plan.dictatePlaceholder}
            minHeight={110}
          />
          <FormActions>
            <Button
              label={t.plan.toSettings}
              variant="secondary"
              disabled={!dictation.trim()}
              loading={parse.isPending}
              onPress={() => parse.mutate(dictation, { onSuccess: applyParsed })}
            />
          </FormActions>
          <ErrorText>{parse.error?.message}</ErrorText>
        </Card>
      }
    />
  );
}
