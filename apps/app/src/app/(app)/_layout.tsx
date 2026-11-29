import { Redirect, router, Stack, usePathname } from 'expo-router';

import { AppShell, color, type NavItem, useIsWide } from '@sannidhi/ui';
import { Account } from '@/components/account';
import { useT } from '@/i18n';
import { FocusProvider, useFocusMode } from '@/lib/focus';
import { navFor } from '@/lib/nav';
import { useAlertCount, useChatUnread } from '@/lib/queries';
import { homeFor, useSession } from '@/lib/session';

/**
 * Everything behind sign-in: one guard and one shell (floating sidebar on wide screens,
 * top bar and tabs on phones) for every page, so screens only render their own content.
 */
export default function SignedInLayout() {
  return (
    <FocusProvider>
      <Shell />
    </FocusProvider>
  );
}

function Shell() {
  const t = useT();
  const { user } = useSession();
  const { focused } = useFocusMode();
  const pathname = usePathname();
  const alerts = useAlertCount();
  const unreadChats = useChatUnread().data?.total ?? 0;
  const wide = useIsWide();
  if (!user) return <Redirect href="/" />;

  const open = alerts.data?.new ?? 0;
  const nav: NavItem[] = navFor(user.role, t).map((link) => ({
    key: link.key,
    label: link.label,
    icon: link.icon,
    badge: link.alertBadge ? open : link.chatBadge ? unreadChats : undefined,
    sidebar: link.sidebar,
    tab: link.tab,
    active: [...link.match, ...(wide ? [] : (link.matchNarrow ?? []))].some((p) =>
      pathname.startsWith(p),
    ),
    onPress: () => router.navigate(link.href),
  }));

  return (
    <AppShell
      nav={nav}
      bare={focused}
      onHome={() => router.navigate(homeFor(user.role))}
      account={(slot) => <Account {...slot} />}>
      {/* Pages swap in place with a short fade: the app frame never moves. */}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: color.bg },
          animation: 'fade',
          animationDuration: 150,
        }}
      />
    </AppShell>
  );
}
