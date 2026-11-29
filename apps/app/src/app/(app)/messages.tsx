import { useLocalSearchParams } from 'expo-router';

import { Page } from '@sannidhi/ui';
import { ChatInbox } from '@/components/chat';
import { useT } from '@/i18n';

/** Everyone's chats: each member's care group and private chats. `?chat=` opens one. */
export default function MessagesPage() {
  const t = useT();
  const { chat } = useLocalSearchParams<{ chat?: string }>();
  return (
    <Page title={t.chat.title} subtitle={t.chat.subtitle} scroll={false}>
      <ChatInbox openId={chat ? Number(chat) : undefined} />
    </Page>
  );
}
