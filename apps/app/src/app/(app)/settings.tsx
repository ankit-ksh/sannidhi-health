import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Dialog, LinkList, LinkRow, Page, Small, space } from '@sannidhi/ui';
import { Avatar } from '@/components/account';
import { LanguageChoice } from '@/components/language-choice';
import { ReachChoice } from '@/components/reach-choice';
import { SoundSwitch } from '@/components/sound-choice';
import { LANGUAGES, useLanguage, useT } from '@/i18n';
import { goBack } from '@/lib/nav';
import { useReach } from '@/lib/queries';
import { homeFor, useSession } from '@/lib/session';
import { canPlaySounds } from '@/lib/sound';

/**
 * Personal settings, laid out like a chat app's: you at the top (opens Profile), then one
 * list of settings, each showing its current value. Tapping one opens its choices.
 */
export default function SettingsPage() {
  const t = useT();
  const { user } = useSession();
  const { lang } = useLanguage();
  const reach = useReach().reach.data;
  const [open, setOpen] = useState<'reach' | 'language' | null>(null);
  const close = () => setOpen(null);

  const reachValue = reach
    ? reach.reach_by === 'phone'
      ? [t.talk.reachPhone, reach.phone].filter(Boolean).join(' · ')
      : t.talk.reachApp
    : undefined;

  return (
    <Page
      title={t.settings.title}
      subtitle={t.settings.subtitle}
      back={() => goBack(user ? homeFor(user.role) : '/')}>
      {user ? (
        <LinkList>
          <LinkRow
            leading={<Avatar user={user} size={56} />}
            title={user.name}
            hint={t.role[user.role]}
            onPress={() => router.push('/profile')}
          />
        </LinkList>
      ) : null}
      <LinkList>
        <LinkRow
          icon="call-outline"
          title={t.talk.reachTitle}
          hint={reachValue}
          onPress={() => setOpen('reach')}
        />
        {canPlaySounds ? (
          <LinkRow
            icon="musical-notes-outline"
            title={t.settings.sounds}
            hint={t.settings.soundsHint}
            right={<SoundSwitch />}
          />
        ) : null}
        <LinkRow
          icon="language-outline"
          title={t.settings.language}
          hint={LANGUAGES.find((l) => l.code === lang)?.name}
          onPress={() => setOpen('language')}
        />
      </LinkList>

      <Dialog visible={open === 'reach'} title={t.talk.reachTitle} onClose={close}>
        <View style={{ gap: space.md }}>
          <Small>{t.talk.reachHint}</Small>
          <ReachChoice />
        </View>
      </Dialog>
      <Dialog visible={open === 'language'} title={t.settings.language} onClose={close}>
        <View style={{ gap: space.md }}>
          <Small>{t.settings.languageHint}</Small>
          <LanguageChoice />
        </View>
      </Dialog>
    </Page>
  );
}
