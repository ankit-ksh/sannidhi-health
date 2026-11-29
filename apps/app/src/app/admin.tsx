import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Body,
  Brand,
  Button,
  color,
  ErrorText,
  FieldLabel,
  font,
  H1,
  Icon,
  Loading,
  Screen,
  Section,
  Segmented,
  Small,
  space,
  TextField,
} from '@sannidhi/ui';
import { LanguageMenu } from '@/components/language-choice';
import { useT } from '@/i18n';
import type { AiProvider, AiSetup } from '@/lib/api';
import { keys, useAdminAi, useSaveAdminAi, useTestAdminAi } from '@/lib/queries';

const NAMES: Record<AiProvider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
};

/**
 * The AI setup, for the team running the app: provider, models and API keys. Off unless
 * the server has ADMIN_TOKEN; the token is asked for here, held in memory only, and sent
 * with each request. Not linked from the app: open /admin.
 */
export default function AdminPage() {
  const t = useT();
  const qc = useQueryClient();
  const [typed, setTyped] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const setup = useAdminAi(token);

  // A fresh try each time: drop the last answer (e.g. "Wrong admin token") first.
  const unlock = () => {
    qc.removeQueries({ queryKey: keys.adminAi });
    setToken(typed.trim());
  };
  const lock = () => {
    setToken(null);
    setTyped('');
    qc.removeQueries({ queryKey: keys.adminAi });
  };

  return (
    <Screen>
      <View style={styles.top}>
        <Brand />
        <LanguageMenu />
      </View>
      <View style={styles.head}>
        <H1>{t.admin.title}</H1>
        <Body muted>{t.admin.subtitle}</Body>
      </View>

      {!token || setup.isError ? (
        <View style={styles.unlock}>
          <FieldLabel>{t.admin.tokenLabel}</FieldLabel>
          <TextField
            accessibilityLabel={t.admin.tokenLabel}
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={() => typed.trim() && unlock()}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Small>{t.admin.tokenHint}</Small>
          <ErrorText>{token ? setup.error?.message : null}</ErrorText>
          <View style={{ alignItems: 'flex-start' }}>
            <Button
              label={t.admin.unlock}
              icon="lock-open-outline"
              disabled={!typed.trim()}
              onPress={unlock}
            />
          </View>
        </View>
      ) : !setup.data ? (
        <Loading />
      ) : (
        <SetupForm token={token} setup={setup.data} onLock={lock} />
      )}
    </Screen>
  );
}

function SetupForm({
  token,
  setup,
  onLock,
}: {
  token: string;
  setup: AiSetup;
  onLock: () => void;
}) {
  const t = useT();
  const save = useSaveAdminAi(token);
  const test = useTestAdminAi(token);
  const [provider, setProvider] = useState<AiProvider | ''>(setup.provider);
  const [model, setModel] = useState(setup.model);
  const [summaryModel, setSummaryModel] = useState(setup.summary_model);
  const [newKeys, setNewKeys] = useState<Partial<Record<AiProvider, string>>>({});

  // The defaults shown as placeholders: the chosen (or active) provider's own.
  const shown = setup.providers.find((p) => p.name === (provider || setup.active_provider));
  const changed =
    provider !== setup.provider ||
    model !== setup.model ||
    summaryModel !== setup.summary_model ||
    Object.keys(newKeys).length > 0;

  const submit = () =>
    save.mutate(
      { provider, model, summary_model: summaryModel, keys: newKeys },
      {
        onSuccess: () => {
          setNewKeys({});
          test.reset();
        },
      },
    );

  return (
    <View style={{ gap: space.xxl }}>
      <Section title={t.admin.inUse}>
        <View style={styles.status}>
          <Icon
            name={setup.live ? 'checkmark-circle' : 'pause-circle-outline'}
            size={22}
            color={setup.live ? color.primary : color.textMuted}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Body>
              {setup.live && setup.active_provider
                ? t.admin.live(NAMES[setup.active_provider], setup.active_model ?? '')
                : t.admin.demo}
            </Body>
            {setup.live && setup.active_summary_model ? (
              <Small>{t.admin.summaries(setup.active_summary_model)}</Small>
            ) : null}
          </View>
          <Button
            label={t.admin.test}
            variant="secondary"
            loading={test.isPending}
            onPress={() => test.mutate()}
          />
        </View>
        {test.data ? (
          test.data.ok ? (
            <Small style={{ color: color.primary }}>{t.admin.testOk(test.data.ms ?? 0)}</Small>
          ) : (
            <ErrorText>{test.data.error}</ErrorText>
          )
        ) : null}
        <ErrorText>{test.error?.message}</ErrorText>
      </Section>

      <Section title={t.admin.provider} hint={t.admin.providerHint}>
        <Segmented
          label={t.admin.provider}
          value={provider}
          onChange={setProvider}
          options={[
            { value: '' as const, label: t.admin.auto },
            ...setup.providers.map((p) => ({ value: p.name, label: NAMES[p.name] })),
          ]}
        />
      </Section>

      <Section title={t.admin.models} hint={t.admin.modelsHint}>
        <View style={styles.field}>
          <FieldLabel>{t.admin.model}</FieldLabel>
          <TextField
            accessibilityLabel={t.admin.model}
            value={model}
            onChangeText={setModel}
            placeholder={shown?.fast}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
        <View style={styles.field}>
          <FieldLabel>{t.admin.summaryModel}</FieldLabel>
          <TextField
            accessibilityLabel={t.admin.summaryModel}
            value={summaryModel}
            onChangeText={setSummaryModel}
            placeholder={model || shown?.smart}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      </Section>

      <Section title={t.admin.keys} hint={t.admin.keysHint}>
        {setup.providers.map(({ name }) => {
          const state = setup.keys[name];
          const removing = newKeys[name] === '';
          return (
            <View key={name} style={styles.keyRow}>
              <View style={styles.keyHead}>
                <Text style={styles.keyName}>{NAMES[name]}</Text>
                <Small>
                  {removing
                    ? t.admin.removing
                    : state.set && state.hint
                      ? state.source === 'admin'
                        ? t.admin.keySaved(state.hint)
                        : t.admin.keyEnv(state.hint)
                      : t.admin.keyNone}
                </Small>
              </View>
              <View style={styles.keyInput}>
                <TextField
                  accessibilityLabel={`${NAMES[name]} · ${t.admin.newKey}`}
                  value={removing ? '' : (newKeys[name] ?? '')}
                  onChangeText={(v) => setNewKeys((k) => ({ ...k, [name]: v }))}
                  placeholder={t.admin.newKey}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{ flex: 1 }}
                />
                {state.source === 'admin' ? (
                  <Button
                    label={t.admin.remove}
                    variant="ghost"
                    onPress={() => setNewKeys((k) => ({ ...k, [name]: '' }))}
                  />
                ) : null}
              </View>
            </View>
          );
        })}
      </Section>

      <View style={styles.actions}>
        <Button label={t.admin.lock} variant="ghost" icon="lock-closed-outline" onPress={onLock} />
        <View style={styles.saveSide}>
          {save.isSuccess && !changed ? <Small>{t.admin.saved}</Small> : null}
          <ErrorText>{save.error?.message}</ErrorText>
          <Button
            label={t.admin.save}
            disabled={!changed}
            loading={save.isPending}
            onPress={submit}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  head: { gap: space.xs },
  unlock: { gap: space.sm, maxWidth: 480 },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  field: { gap: space.xs },
  keyRow: {
    gap: space.sm,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  keyHead: { flexDirection: 'row', alignItems: 'baseline', gap: space.md, flexWrap: 'wrap' },
  keyName: { fontSize: font.body, fontWeight: '700', color: color.text },
  keyInput: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.md,
    paddingTop: space.lg,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  saveSide: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
});
