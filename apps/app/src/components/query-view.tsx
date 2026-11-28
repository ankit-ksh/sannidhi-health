import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { ErrorState, Loading } from '@sannidhi/ui';

/**
 * Loading, error and retry for any query, the same way everywhere.
 * Children render only once data is there.
 */
export function QueryView<T>({
  query,
  loadingLabel,
  children,
}: {
  query: UseQueryResult<T, Error>;
  loadingLabel?: string;
  children: (data: T) => ReactNode;
}) {
  if (query.isError) return <ErrorState message={query.error.message} onRetry={query.refetch} />;
  if (query.data === undefined) return <Loading label={loadingLabel} />;
  return <>{children(query.data)}</>;
}
