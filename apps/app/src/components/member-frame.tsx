import { router } from 'expo-router';
import type { ReactNode } from 'react';

import { type Crumb, Page } from '@sannidhi/ui';
import { QueryView } from '@/components/query-view';
import { useT } from '@/i18n';
import type { MemberDetail } from '@/lib/api';
import { useMember } from '@/lib/queries';
import { homeFor, useSession } from '@/lib/session';

/** Breadcrumbs back to the list this member was opened from, then the member. */
export function useMemberCrumbs() {
  const t = useT();
  const { user } = useSession();
  return (m: MemberDetail, section?: string): Crumb[] => {
    const root: Crumb =
      user?.role === 'care_lead'
        ? { label: t.nav.members, onPress: () => router.navigate('/members') }
        : { label: t.nav.home, onPress: () => user && router.navigate(homeFor(user.role)) };
    const self: Crumb = section
      ? { label: m.name, onPress: () => router.navigate({ pathname: '/member/[id]', params: { id: m.id } }) }
      : { label: m.name };
    return section ? [root, self, { label: section }] : [root, self];
  };
}

/** One part of a member's record on its own page: Calls, Care plan, Notes, ... */
export function MemberSection({
  id,
  title,
  subtitle,
  scroll,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  /** false: the page fills the screen and its parts scroll on their own. */
  scroll?: boolean;
  children: (m: MemberDetail) => ReactNode;
}) {
  const member = useMember(id);
  const crumbs = useMemberCrumbs();
  return (
    <QueryView query={member}>
      {(m) => (
        <Page crumbs={crumbs(m, title)} title={title} subtitle={subtitle} scroll={scroll}>
          {children(m)}
        </Page>
      )}
    </QueryView>
  );
}
