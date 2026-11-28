import type { Href } from 'expo-router';

import type { Role } from './api';

export interface NavLink {
  key: string;
  label: string;
  icon: string;
  href: Href;
  /** Path prefixes that count as "inside" this item (e.g. a member page under Members). */
  match: string[];
  /** Show the open-alerts count. */
  alertBadge?: boolean;
}

/** What each role sees in the sidebar. Access itself is enforced by the API. */
export function navFor(role: Role): NavLink[] {
  if (role === 'care_lead') {
    return [
      { key: 'members', label: 'Members', icon: '👥', href: '/lead', match: ['/lead', '/member'] },
      { key: 'alerts', label: 'Alerts', icon: '🔔', href: '/alerts', match: ['/alerts'], alertBadge: true },
    ];
  }
  if (role === 'care_circle') {
    return [
      { key: 'people', label: 'Your people', icon: '🏡', href: '/circle', match: ['/circle', '/member'] },
      { key: 'alerts', label: 'Alerts', icon: '🔔', href: '/alerts', match: ['/alerts'], alertBadge: true },
    ];
  }
  // Members get one screen with one big button: no navigation to learn.
  return [{ key: 'home', label: 'Ghar · Home', icon: '🏠', href: '/me', match: ['/me'] }];
}
