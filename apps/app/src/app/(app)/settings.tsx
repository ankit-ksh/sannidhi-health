import { router } from 'expo-router';

import { Card, LinkList, LinkRow, Page, Section } from '@sannidhi/ui';
import { LanguageChoice } from '@/components/language-choice';
import { useT } from '@/i18n';
import { useSession } from '@/lib/session';

/** Personal settings: the account (opens Profile) and the app's language. */
export default function SettingsPage() {
  const t = useT();
  const { user } = useSession();
  return (
    <Page title={t.settings.title} subtitle={t.settings.subtitle}>
      <Section title={t.settings.account}>
        <LinkList>
          <LinkRow
            icon="person-circle-outline"
            title={user?.name ?? t.nav.profile}
            hint={t.settings.profileHint}
            onPress={() => router.push('/profile')}
          />
        </LinkList>
      </Section>
      <Section title={t.settings.language} hint={t.settings.languageHint}>
        <Card>
          <LanguageChoice />
        </Card>
      </Section>
    </Page>
  );
}
