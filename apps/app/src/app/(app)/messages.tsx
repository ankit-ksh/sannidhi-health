import { useLocalSearchParams } from 'expo-router';

import { Page, useIsWide } from '@sannidhi/ui';
import { ChatInbox, useChatHeading } from '@/components/chat';
import { useT } from '@/i18n';
import { goBack } from '@/lib/nav';

/**
 * Everyone's chats: each member's care group and private chats. `?chat=` opens one; on
 * phones that chat is its own screen, with its name and a back arrow in the top bar.
 */
export default function MessagesPage() {
  const t = useT();
  const { chat } = useLocalSearchParams<{ chat?: string }>();
  const id = chat ? Number(chat) : undefined;
  const thread = !useIsWide() && id != null;
  const heading = useChatHeading(thread ? id : undefined);
  return (
    <Page
      plain={!!thread}
      title={t.chat.title}
      subtitle={thread ? heading?.people : t.chat.subtitle}
      crumbs={
        thread
          ? [
              { label: t.chat.title, onPress: () => goBack('/messages') },
              { label: heading?.title ?? '' },
            ]
          : undefined
      }
      scroll={false}>
      <ChatInbox openId={id} />
    </Page>
  );
}
