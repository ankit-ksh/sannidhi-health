import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import {
  Body,
  Button,
  Card,
  Chip,
  Composer,
  color,
  ErrorText,
  FieldLabel,
  font,
  IconButton,
  Row,
  Small,
  space,
  TextField,
  FormActions,
} from "@sannidhi/ui";
import { type Plan } from "@/lib/api";
import { useT } from "@/i18n";
import {
  CALL_LANGUAGES,
  DAY_KEYS,
  isOtherLanguage,
  TOPIC_KEYS,
  useFormat,
} from "@/lib/format";
import { useSavePlan } from "@/lib/queries";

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
      {plan.language_notes ? (
        <Small>{t.plan.languageNotesShown(plan.language_notes)}</Small>
      ) : null}
      <Small>
        {t.plan.asks(plan.topics.map(f.topic).join(t.plan.listJoin))}
      </Small>
      {plan.alert_rule ? <Small>{t.plan.rule(plan.alert_rule)}</Small> : null}
    </View>
  );
}

const EMPTY: Plan = {
  dictation: "",
  days: [],
  time: "10:00",
  language: "hi-IN",
  language_notes: "",
  topics: [],
  alert_rule: "",
  no_calls_to_lead: [],
};

/** Someone who looks after the member (or the member), for "who may call you". */
export interface PlanPerson {
  user_id: string;
  name: string;
  relation: string;
}

const same = (a: Plan, b: Plan) =>
  a.time === b.time &&
  a.language === b.language &&
  (a.language_notes ?? "") === (b.language_notes ?? "") &&
  a.alert_rule === b.alert_rule &&
  [...a.days].sort().join() === [...b.days].sort().join() &&
  a.topics.join("|") === b.topics.join("|") &&
  [...(a.no_calls_to_lead ?? [])].sort().join() ===
    [...(b.no_calls_to_lead ?? [])].sort().join();

const isKnown = (k: string) => (TOPIC_KEYS as readonly string[]).includes(k);

/**
 * The care plan itself, ready to edit: change any field and Save. Besides the usual topics,
 * the Care Lead can add questions of their own, which Sannidhi asks as written. People
 * without edit rights see a summary.
 */
export function PlanEditor({
  memberId,
  plan,
  canEdit,
  callers,
}: {
  memberId: string;
  plan: Plan | null;
  canEdit: boolean;
  /** Given only to the Care Lead: the people who may be allowed to call them. */
  callers?: PlanPerson[];
}) {
  const t = useT();
  const f = useFormat();
  const base = plan ?? EMPTY;
  const [draft, setDraft] = useState<Plan>(base);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = useSavePlan(memberId);

  if (!canEdit) {
    return (
      <Card>
        {plan ? <PlanSummary plan={plan} /> : <Body muted>{t.plan.none}</Body>}
      </Card>
    );
  }

  const dirty = !same(draft, base);
  const change = (next: Plan) => {
    setDraft(next);
    setSaved(false);
    setError(null);
  };
  const own = draft.topics.filter((k) => !isKnown(k));
  const other = isOtherLanguage(draft.language);
  const addQuestion = () => {
    const q = question.trim().replace(/\s+/g, " ");
    if (!q) return;
    if (!draft.topics.includes(q))
      change({ ...draft, topics: [...draft.topics, q] });
    setQuestion("");
  };
  const toggle = (list: string[], key: string): string[] =>
    list.includes(key) ? list.filter((k) => k !== key) : [...list, key];

  const submit = () => {
    if (!draft.days.length) return setError(t.plan.needDay);
    if (!TIME_RE.test(draft.time)) return setError(t.plan.badTime);
    if (!draft.topics.length) return setError(t.plan.needTopic);
    if (!draft.language.trim()) return setError(t.plan.needLanguage);
    setError(null);
    save.mutate(
      {
        ...draft,
        language: draft.language.trim(),
        days: DAY_KEYS.filter((d) => draft.days.includes(d)),
      },
      { onSuccess: () => setSaved(true) },
    );
  };

  return (
    <Card style={{ gap: space.sm }}>
      <FieldLabel>{t.plan.days}</FieldLabel>
      <Row>
        {DAY_KEYS.map((d) => (
          <Chip
            key={d}
            label={f.day(d)}
            selected={draft.days.includes(d)}
            onPress={() => change({ ...draft, days: toggle(draft.days, d) })}
          />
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
      {TIME_RE.test(draft.time) ? (
        <Small>{t.plan.timeIs(f.time12(draft.time))}</Small>
      ) : null}

      <FieldLabel>{t.plan.language}</FieldLabel>
      <Row>
        {CALL_LANGUAGES.map((code) => (
          <Chip
            key={code}
            single
            label={f.callLanguage(code)}
            selected={draft.language === code}
            onPress={() => change({ ...draft, language: code })}
          />
        ))}
        <Chip
          single
          label={t.plan.languageOther}
          selected={other}
          onPress={() => (other ? null : change({ ...draft, language: "" }))}
        />
      </Row>
      {other ? (
        <>
          <TextField
            accessibilityLabel={t.plan.languageOtherA11y}
            value={draft.language}
            onChangeText={(language) => change({ ...draft, language })}
            placeholder={t.plan.languageOtherPlaceholder}
            maxLength={40}
            style={{ maxWidth: 320 }}
          />
          <Small>{t.plan.languageOtherHint}</Small>
        </>
      ) : null}

      <FieldLabel>{t.plan.languageNotes}</FieldLabel>
      <TextField
        accessibilityLabel={t.plan.languageNotes}
        value={draft.language_notes ?? ""}
        onChangeText={(language_notes) => change({ ...draft, language_notes })}
        placeholder={t.plan.languageNotesPlaceholder}
        maxLength={300}
      />
      <Small>{t.plan.languageNotesHint}</Small>

      <FieldLabel>{t.plan.topics}</FieldLabel>
      <Row>
        {TOPIC_KEYS.map((k) => (
          <Chip
            key={k}
            label={f.topic(k)}
            selected={draft.topics.includes(k)}
            onPress={() =>
              change({ ...draft, topics: toggle(draft.topics, k) })
            }
          />
        ))}
      </Row>

      <FieldLabel>{t.plan.own}</FieldLabel>
      <Small>{t.plan.ownHint}</Small>
      {own.map((q) => (
        <View key={q} style={styles.question}>
          <Text style={styles.questionText}>{q}</Text>
          <IconButton
            icon="close"
            label={t.plan.ownRemove(q)}
            onPress={() =>
              change({ ...draft, topics: draft.topics.filter((k) => k !== q) })
            }
          />
        </View>
      ))}
      <Composer
        accessibilityLabel={t.plan.ownA11y}
        value={question}
        onChangeText={setQuestion}
        onSend={addQuestion}
        placeholder={t.plan.ownPlaceholder}
        sendLabel={t.plan.ownAdd}
        sendIcon="add"
        maxLength={200}
        singleLine
      />

      {callers?.length ? (
        <>
          <FieldLabel>{t.plan.callsTitle}</FieldLabel>
          <Small>{t.plan.callsHint}</Small>
          <Row>
            {callers.map((p) => {
              const off = (draft.no_calls_to_lead ?? []).includes(p.user_id);
              return (
                <Chip
                  key={p.user_id}
                  label={t.plan.caller(p.name, p.relation)}
                  selected={!off}
                  onPress={() =>
                    change({
                      ...draft,
                      no_calls_to_lead: toggle(
                        draft.no_calls_to_lead ?? [],
                        p.user_id,
                      ),
                    })
                  }
                />
              );
            })}
          </Row>
        </>
      ) : null}

      <FieldLabel>{t.plan.alertRule}</FieldLabel>
      <TextField
        accessibilityLabel={t.plan.alertRule}
        value={draft.alert_rule}
        onChangeText={(rule) => change({ ...draft, alert_rule: rule })}
      />

      <ErrorText>{error ?? save.error?.message}</ErrorText>
      <View style={{ marginTop: space.sm }}>
        <FormActions>
          {saved && !dirty ? (
            <Small>{t.plan.saved}</Small>
          ) : dirty ? (
            <Small>{t.plan.unsaved}</Small>
          ) : null}
          {dirty ? (
            <Button
              label={t.plan.reset}
              icon="refresh"
              variant="ghost"
              onPress={() => change(base)}
            />
          ) : null}
          <Button
            label={t.plan.save}
            icon="checkmark"
            onPress={submit}
            loading={save.isPending}
            disabled={!dirty && !!plan}
          />
        </FormActions>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  question: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingLeft: space.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.border,
  },
  questionText: {
    flex: 1,
    fontSize: font.body,
    color: color.text,
    paddingVertical: space.sm,
  },
});
