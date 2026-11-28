import { Page } from '@sannidhi/ui';
import { AlertsTable } from '@/components/alerts-table';
import { useT } from '@/i18n';

/** Every alert the viewer may see: search, filter, page. Shared by Care Leads and Care Circles. */
export default function AlertsPage() {
  const t = useT();
  return (
    <Page title={t.alerts.title} subtitle={t.alerts.subtitle}>
      <AlertsTable />
    </Page>
  );
}
