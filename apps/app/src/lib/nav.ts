import type { IconName } from '@sannidhi/ui';
import { type Href, router } from 'expo-router';

import type { Dict } from '@/i18n/en';

import type { Role } from './api';

export interface NavLink {
  key: string;
  label: string;
  icon: IconName;
  href: Href;
  /** Path prefixes that count as "inside" this item (e.g. a member page under Members). */
  match: string[];
  /** Extra paths that count as this item only on phones (no sidebar). */
  matchNarrow?: string[];
  /** Show the open-alerts count. */
  alertBadge?: boolean;
  /** Show the unread chat count. */
  chatBadge?: boolean;
  /** Sidebar placement on wide screens (see NavItem.sidebar). */
  sidebar?: 'top' | 'bottom' | 'hidden';
  /** Phone bottom tab (default true). */
  tab?: boolean;
  /** Phones: an icon in the top bar instead of a tab. */
  bar?: boolean;
}

/**
 * What each role sees in the sidebar and bottom tabs. Access is enforced by the API.
 * Phones keep at most four tabs, like a chat app: Alerts is a bell in the top bar and
 * Settings opens from your avatar there.
 */
export function navFor(role: Role, t: Dict): NavLink[] {
  const home = (href: Href, match: string[]): NavLink => ({
    key: 'home',
    label: t.nav.home,
    icon: 'home-outline',
    href,
    match,
  });
  const alerts: NavLink = {
    key: 'alerts',
    label: t.nav.alerts,
    icon: 'notifications-outline',
    href: '/alerts',
    match: ['/alerts'],
    alertBadge: true,
    bar: true,
  };
  const messages: NavLink = {
    key: 'messages',
    label: t.nav.messages,
    icon: 'chatbubbles-outline',
    href: '/messages',
    match: ['/messages'],
    chatBadge: true,
  };
  const calls: NavLink = {
    key: 'calls',
    label: t.nav.calls,
    icon: 'call-outline',
    href: '/calls',
    match: ['/calls', '/talk'],
  };
  const common: NavLink[] = [
    {
      key: 'settings',
      label: t.nav.settings,
      icon: 'settings-outline',
      href: '/settings',
      match: ['/settings'],
      // Phones reach Profile from Settings; wide screens have their own account row.
      matchNarrow: ['/profile'],
      sidebar: 'bottom',
      tab: false,
    },
    // Wide: the account row opens Profile. Phones: Settings › Profile.
    {
      key: 'profile',
      label: t.nav.profile,
      icon: 'person-circle-outline',
      href: '/profile',
      match: [],
      sidebar: 'hidden',
      tab: false,
    },
  ];

  if (role === 'care_lead') {
    return [
      home('/lead', ['/lead']),
      {
        key: 'members',
        label: t.nav.members,
        icon: 'people-outline',
        href: '/members',
        match: ['/members', '/member'],
      },
      messages,
      { ...calls, match: ['/calls', '/call', '/talk'] }, // a call the lead starts lives here too
      alerts,
      ...common,
    ];
  }
  if (role === 'care_circle') {
    return [home('/circle', ['/circle', '/member']), messages, calls, alerts, ...common];
  }
  // Members: home with one big button, and their family's chat.
  return [home('/me', ['/me', '/call']), messages, calls, ...common];
}

/** Back to where you came from, or to `fallback` when the page was opened directly. */
export function goBack(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.navigate(fallback);
}
