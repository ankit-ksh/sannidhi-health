import { Page } from '@sannidhi/ui';
import { AlertList } from '@/components/alert-list';
import { useT } from '@/i18n';

/** Every alert the viewer may see, newest first. Shared by Care Leads and Care Circles. */
export default function AlertsPage() {
  const t = useT();
  return (
    <Page title={t.alerts.title} subtitle={t.alerts.subtitle}>
      <AlertList emptyText={t.alerts.none} />
    </Page>
  );
}
