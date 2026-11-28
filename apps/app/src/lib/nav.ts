import type { IconName } from '@sannidhi/ui';
import type { Href } from 'expo-router';

import type { Dict } from '@/i18n/en';

import type { Role } from './api';

export interface NavLink {
  key: string;
  label: string;
  icon: IconName;
  href: Href;
  /** Path prefixes that count as "inside" this item (e.g. a member page under Members). */
  match: string[];
  /** Show the open-alerts count. */
  alertBadge?: boolean;
  /** Sidebar placement on wide screens (see NavItem.sidebar). */
  sidebar?: 'top' | 'bottom' | 'hidden';
}

/** What each role sees in the sidebar. Access itself is enforced by the API. */
export function navFor(role: Role, t: Dict): NavLink[] {
  const common: NavLink[] = [
    { key: 'settings', label: t.nav.settings, icon: 'settings-outline', href: '/settings', match: ['/settings'], sidebar: 'bottom' },
    // The account row at the foot of the sidebar opens Profile; phones get a tab.
    { key: 'profile', label: t.nav.profile, icon: 'person-circle-outline', href: '/profile', match: ['/profile'], sidebar: 'hidden' },
  ];
  const alerts: NavLink = {
    key: 'alerts',
    label: t.nav.alerts,
    icon: 'notifications-outline',
    href: '/alerts',
    match: ['/alerts'],
    alertBadge: true,
  };
  if (role === 'care_lead') {
    return [
      { key: 'members', label: t.nav.members, icon: 'people-outline', href: '/lead', match: ['/lead', '/member', '/call'] },
      alerts,
      ...common,
    ];
  }
  if (role === 'care_circle') {
    return [
      { key: 'people', label: t.nav.people, icon: 'heart-outline', href: '/circle', match: ['/circle', '/member'] },
      alerts,
      ...common,
    ];
  }
  // Members: home with one big button, plus their own profile and settings.
  return [
    { key: 'home', label: t.nav.home, icon: 'home-outline', href: '/me', match: ['/me', '/call'] },
    ...common,
  ];
}
