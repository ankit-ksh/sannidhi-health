import { Page } from '@sannidhi/ui';
import { AlertsTable } from '@/components/alerts-table';
import { useT } from '@/i18n';
import { goBack } from '@/lib/nav';
import { homeFor, useSession } from '@/lib/session';

/** Every alert the viewer may see: search, filter, page. Shared by Care Leads and Care Circles. */
export default function AlertsPage() {
  const t = useT();
  const { user } = useSession();
  return (
    <Page
      title={t.alerts.title}
      subtitle={t.alerts.subtitle}
      back={() => goBack(user ? homeFor(user.role) : '/')}>
      <AlertsTable />
    </Page>
  );
}
