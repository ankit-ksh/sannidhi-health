import type { IconName } from '@sannidhi/ui';
import type { Href } from 'expo-router';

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
}

/** What each role sees in the sidebar. Access itself is enforced by the API. */
export function navFor(role: Role): NavLink[] {
  if (role === 'care_lead') {
    return [
      { key: 'members', label: 'Members', icon: 'people-outline', href: '/lead', match: ['/lead', '/member'] },
      { key: 'alerts', label: 'Alerts', icon: 'notifications-outline', href: '/alerts', match: ['/alerts'], alertBadge: true },
    ];
  }
  if (role === 'care_circle') {
    return [
      { key: 'people', label: 'Your people', icon: 'heart-outline', href: '/circle', match: ['/circle', '/member'] },
      { key: 'alerts', label: 'Alerts', icon: 'notifications-outline', href: '/alerts', match: ['/alerts'], alertBadge: true },
    ];
  }
  // Members get one screen with one big button: no navigation to learn.
  return [{ key: 'home', label: 'Ghar · Home', icon: 'home-outline', href: '/me', match: ['/me'] }];
}
