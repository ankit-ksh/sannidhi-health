import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Body,
  Brand,
  Button,
  Chip,
  color,
  ErrorText,
  FieldLabel,
  font,
  H1,
  Icon,
  IconButton,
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
import type { AiKeyName, AiKeyState, AiProvider, AiSetup, VoiceProvider } from '@/lib/api';
import { keys, useAdminAi, useSaveAdminAi, useTestAdminAi, useVoicePreview } from '@/lib/queries';

const NAMES: Record<AiKeyName, string> = {
  wispr: 'Wispr Flow',
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
  sarvam: 'Sarvam',
};

const KEY_NAMES: AiKeyName[] = ['wispr', 'anthropic', 'openai', 'gemini', 'openrouter', 'sarvam'];

/**
 * The AI setup, for the team running the app: the language model, Sannidhi's voice in
 * calls, and the API keys. Off unless the server has ADMIN_TOKEN; the token is asked for
 * here, held in memory only, and sent with each request. Not linked from the app: open /admin.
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
  const preview = useVoicePreview(token);
  const [provider, setProvider] = useState<AiProvider | ''>(setup.provider);
  const [model, setModel] = useState(setup.model);
  const [summaryModel, setSummaryModel] = useState(setup.summary_model);
  const [voiceProvider, setVoiceProvider] = useState<VoiceProvider | ''>(setup.voice_provider);
  const [voice, setVoice] = useState(setup.voice);
  const [voiceModel, setVoiceModel] = useState(setup.voice_model);
  const [newKeys, setNewKeys] = useState<Partial<Record<AiKeyName, string>>>({});

  // The defaults shown as placeholders: the chosen (or active) provider's own.
  const shown = setup.providers.find((p) => p.name === (provider || setup.active_provider));
  const voiceInfo = setup.voice_providers.find((p) => p.name === voiceProvider);
  const pickedVoice =
    voiceInfo && voiceInfo.voices.some((v) => v.id === voice) ? voice : voiceInfo?.default_voice;
  // A key for the chosen voice: saved, from .env, or typed just now.
  const voiceKey = voiceInfo
    ? (newKeys[voiceInfo.key] ?? '') !== ''
      ? true
      : newKeys[voiceInfo.key] === ''
        ? false
        : setup.keys[voiceInfo.key].set
    : true;
  const changed =
    provider !== setup.provider ||
    model !== setup.model ||
    summaryModel !== setup.summary_model ||
    voiceProvider !== setup.voice_provider ||
    voice !== setup.voice ||
    voiceModel !== setup.voice_model ||
    Object.keys(newKeys).length > 0;

  const chooseVoiceProvider = (next: VoiceProvider | '') => {
    setVoiceProvider(next);
    // Characters belong to one provider: start from the new one's default.
    setVoice(next === setup.voice_provider ? setup.voice : '');
    setVoiceModel(next === setup.voice_provider ? setup.voice_model : '');
    preview.reset();
  };

  const typedKeys = Object.fromEntries(Object.entries(newKeys).filter(([, v]) => v)) as Record<
    string,
    string
  >;

  const submit = () =>
    save.mutate(
      {
        provider,
        model,
        summary_model: summaryModel,
        voice_provider: voiceProvider,
        voice,
        voice_model: voiceModel,
        keys: newKeys,
      },
      { onSuccess: () => setNewKeys({}) },
    );

  return (
    <View style={{ gap: space.xxl }}>
      <Section title={t.admin.inUse}>
        <StatusLine
          on={setup.live}
          text={
            setup.live && setup.active_provider
              ? t.admin.live(NAMES[setup.active_provider], setup.active_model ?? '')
              : t.admin.demo
          }
          detail={
            setup.live && setup.active_summary_model
              ? t.admin.summaries(setup.active_summary_model)
              : undefined
          }
        />
        <StatusLine
          on={!!setup.active_voice_provider}
          icon="volume-high-outline"
          text={
            setup.active_voice_provider
              ? t.admin.voiceLive(NAMES[setup.active_voice_provider], setup.active_voice ?? '')
              : t.admin.voiceDevice
          }
        />
        <StatusLine
          on={!!setup.active_hearing}
          icon="mic-outline"
          text={
            setup.active_hearing
              ? t.admin.hearingLive(NAMES[setup.active_hearing])
              : t.admin.hearingDevice
          }
        />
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

      <Section title={t.admin.voice} hint={t.admin.voiceHint}>
        <Segmented
          label={t.admin.voice}
          value={voiceProvider}
          onChange={chooseVoiceProvider}
          options={[
            { value: '' as const, label: t.admin.device },
            ...setup.voice_providers.map((p) => ({ value: p.name, label: NAMES[p.name] })),
          ]}
        />
        {voiceInfo ? (
          <>
            {!voiceKey ? (
              <ErrorText>{t.admin.voiceNeedsKey(NAMES[voiceInfo.key])}</ErrorText>
            ) : null}
            <View style={styles.field}>
              <FieldLabel>{t.admin.character}</FieldLabel>
              <View accessibilityRole="radiogroup" style={styles.voices}>
                {voiceInfo.voices.map((v) => (
                  <Chip
                    key={v.id}
                    single
                    label={v.label ? `${v.id} · ${v.label}` : v.id}
                    selected={v.id === pickedVoice}
                    onPress={() => {
                      setVoice(v.id);
                      preview.reset();
                    }}
                  />
                ))}
              </View>
            </View>
            <View style={styles.previewRow}>
              <Button
                label={t.admin.preview(pickedVoice ?? '')}
                icon="play-outline"
                variant="secondary"
                disabled={!voiceKey}
                loading={preview.isPending}
                onPress={() =>
                  preview.mutate({
                    provider: voiceInfo.name,
                    voice: pickedVoice ?? '',
                    model: voiceModel,
                    keys: typedKeys,
                  })
                }
              />
              <ErrorText>{preview.error?.message}</ErrorText>
            </View>
            <View style={styles.field}>
              <FieldLabel>{t.admin.voiceModel}</FieldLabel>
              <TextField
                accessibilityLabel={t.admin.voiceModel}
                value={voiceModel}
                onChangeText={setVoiceModel}
                placeholder={voiceInfo.model}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </>
        ) : null}
      </Section>

      <Section title={t.admin.keys} hint={t.admin.keysHint}>
        {KEY_NAMES.map((name) => (
          <KeyRow
            key={name}
            token={token}
            name={name}
            state={setup.keys[name]}
            value={newKeys[name]}
            onChange={(v) => setNewKeys((k) => ({ ...k, [name]: v }))}
          />
        ))}
      </Section>

      <View style={styles.actions}>
        <Button label={t.admin.lock} variant="ghost" icon="lock-closed-outline" onPress={onLock} />
        <View style={styles.saveSide}>
          {save.isSuccess && !changed ? <Small>{t.admin.saved}</Small> : null}
          <ErrorText>{save.error?.message}</ErrorText>
          <Button
            label={t.admin.save}
            icon="checkmark"
            disabled={!changed}
            loading={save.isPending}
            onPress={submit}
          />
        </View>
      </View>
    </View>
  );
}

function StatusLine({
  on,
  text,
  detail,
  icon,
}: {
  on: boolean;
  text: string;
  detail?: string;
  icon?: 'volume-high-outline' | 'mic-outline';
}) {
  return (
    <View style={styles.status}>
      <Icon
        name={on ? (icon ?? 'checkmark-circle') : (icon ?? 'pause-circle-outline')}
        size={22}
        color={on ? color.primary : color.textMuted}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <Body>{text}</Body>
        {detail ? <Small>{detail}</Small> : null}
      </View>
    </View>
  );
}

/** One API key: where it comes from, a field for a new one, and its own test. */
function KeyRow({
  token,
  name,
  state,
  value,
  onChange,
}: {
  token: string;
  name: AiKeyName;
  state: AiKeyState;
  value: string | undefined;
  onChange: (v: string) => void;
}) {
  const t = useT();
  const test = useTestAdminAi(token);
  const removing = value === '';
  // Test the key typed in the field, else the one in use.
  const canTest = !removing && (!!value || state.set);
  const edit = (v: string) => {
    onChange(v);
    test.reset();
  };
  return (
    <View style={styles.keyRow}>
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
          value={removing ? '' : (value ?? '')}
          onChangeText={edit}
          placeholder={t.admin.newKey}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          style={{ flex: 1 }}
        />
        <IconButton
          icon="flash-outline"
          label={t.admin.testKey(NAMES[name])}
          disabled={!canTest}
          loading={test.isPending}
          onPress={() => test.mutate({ key: name, value: value ?? '' })}
        />
        {state.source === 'admin' ? (
          <Button
            label={t.admin.remove}
            icon="trash-outline"
            variant="ghost"
            onPress={() => edit('')}
          />
        ) : null}
      </View>
      {test.data ? (
        test.data.ok ? (
          <Small style={{ color: color.primary }}>
            {t.admin.testOk(test.data.model ?? '', test.data.ms ?? 0)}
          </Small>
        ) : (
          <ErrorText>{test.data.error}</ErrorText>
        )
      ) : null}
      <ErrorText>{test.error?.message}</ErrorText>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  head: { gap: space.xs },
  unlock: { gap: space.sm, maxWidth: 480 },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  field: { gap: space.xs },
  voices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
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
