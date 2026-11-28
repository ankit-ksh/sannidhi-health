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
  // The generic, translated message; the technical detail goes to the console.
  if (query.isError) {
    console.warn(query.error.message);
    return <ErrorState onRetry={query.refetch} />;
  }
  if (query.data === undefined) return <Loading label={loadingLabel} />;
  return <>{children(query.data)}</>;
}
