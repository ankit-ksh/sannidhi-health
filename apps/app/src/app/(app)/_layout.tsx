import { Redirect, router, Stack, usePathname } from 'expo-router';

import { AppShell, color, type NavItem } from '@sannidhi/ui';
import { Account } from '@/components/account';
import { navFor } from '@/lib/nav';
import { useAlerts } from '@/lib/queries';
import { useSession } from '@/lib/session';

/**
 * Everything behind sign-in: one guard and one shell (sidebar on wide screens, top bar
 * and tabs on phones) for every page, so screens only render their own content.
 */
export default function SignedInLayout() {
  const { user } = useSession();
  const pathname = usePathname();
  const alerts = useAlerts();
  if (!user) return <Redirect href="/" />;

  const open = alerts.data?.filter((a) => !a.acknowledged).length ?? 0;
  const nav: NavItem[] = navFor(user.role).map((link) => ({
    key: link.key,
    label: link.label,
    icon: link.icon,
    badge: link.alertBadge ? open : undefined,
    active: link.match.some((p) => pathname.startsWith(p)),
    onPress: () => router.navigate(link.href),
  }));

  return (
    <AppShell nav={nav} account={<Account />}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }} />
    </AppShell>
  );
}
