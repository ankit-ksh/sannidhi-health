import { Card, Page, Section } from '@sannidhi/ui';
import { LanguageChoice } from '@/components/language-choice';
import { useT } from '@/i18n';

/** Personal settings. For now: the app's language (one at a time). */
export default function SettingsPage() {
  const t = useT();
  return (
    <Page title={t.settings.title} subtitle={t.settings.subtitle}>
      <Section title={t.settings.language} hint={t.settings.languageHint}>
        <Card>
          <LanguageChoice />
        </Card>
      </Section>
    </Page>
  );
}
