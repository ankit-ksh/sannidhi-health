import { Redirect, router, Stack, useGlobalSearchParams, usePathname } from 'expo-router';

import { AppShell, color, type NavItem, useIsWide } from '@sannidhi/ui';
import { Account } from '@/components/account';
import { SoundCues } from '@/components/sound-cues';
import { ScheduledRing } from '@/components/scheduled-ring';
import { TalkProvider } from '@/components/talk';
import { useT } from '@/i18n';
import { navFor } from '@/lib/nav';
import { useAlertCount, useChatUnread } from '@/lib/queries';
import { homeFor, useSession } from '@/lib/session';

/**
 * Everything behind sign-in: one guard and one shell (floating sidebar on wide screens,
 * top bar and tabs on phones) for every page, so screens only render their own content.
 */
export default function SignedInLayout() {
  const t = useT();
  const { user } = useSession();
  const pathname = usePathname();
  const { chat } = useGlobalSearchParams<{ chat?: string }>();
  const alerts = useAlertCount();
  const unreadChats = useChatUnread().data?.total ?? 0;
  const wide = useIsWide();
  if (!user) return <Redirect href="/" />;

  const open = alerts.data?.new ?? 0;
  // Phones: an open chat or a call fills the screen (no tabs), like a chat app.
  const focus = ['/call', '/talk'].includes(pathname) || (pathname === '/messages' && !!chat);
  const nav: NavItem[] = navFor(user.role, t).map((link) => ({
    key: link.key,
    label: link.label,
    icon: link.icon,
    badge: link.alertBadge ? open : link.chatBadge ? unreadChats : undefined,
    sidebar: link.sidebar,
    tab: link.tab,
    bar: link.bar,
    active: [...link.match, ...(wide ? [] : (link.matchNarrow ?? []))].some(
      (p) =>
        // Whole path segments: '/me' must not match '/messages', nor '/call' match '/calls'.
        pathname === p || pathname.startsWith(`${p}/`),
    ),
    onPress: () => router.navigate(link.href),
  }));

  return (
    <TalkProvider>
      <SoundCues />
      <ScheduledRing />
      <AppShell
        nav={nav}
        onHome={() => router.navigate(homeFor(user.role))}
        focus={focus}
        account={(slot) => <Account {...slot} />}>
        {/* Pages swap in place with a short fade: the app frame never moves. */}
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: color.surface },
            animation: 'fade',
            animationDuration: 150,
          }}
        />
      </AppShell>
    </TalkProvider>
  );
}
