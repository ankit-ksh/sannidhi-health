import { Page } from '@sannidhi/ui';
import { AlertList } from '@/components/alert-list';

/** Every alert the viewer may see, newest first. Shared by Care Leads and Care Circles. */
export default function AlertsPage() {
  return (
    <Page title="Alerts" subtitle="Changes Sannidhi noticed. Mark each one as seen once handled.">
      <AlertList emptyText="No alerts right now." />
    </Page>
  );
}
