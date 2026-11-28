import { useEffect, useState } from 'react';

import type { TableSort } from '@sannidhi/ui';

import type { ListParams } from './queries';

/** Wait until typing pauses before searching. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}

/**
 * The state behind a searchable, filterable, paged list. Changing the search or a filter
 * goes back to page 1. `params` is what to send to the server.
 */
export function useListState({
  size = 10,
  filters: initial = {},
  sort: initialSort = null,
}: {
  size?: number;
  filters?: Record<string, string | null>;
  sort?: TableSort | null;
} = {}) {
  const [search, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(initial);
  const [sort, setSortState] = useState<TableSort | null>(initialSort);
  const q = useDebounced(search.trim());

  const setSearch = (text: string) => {
    setSearchText(text);
    setPage(1);
  };
  const setFilter = (id: string, value: string | null) => {
    setFilters((f) => ({ ...f, [id]: value }));
    setPage(1);
  };
  const setSort = (next: TableSort | null) => {
    setSortState(next);
    setPage(1);
  };

  const params: ListParams = {
    q,
    page,
    size,
    ...filters,
    ...(sort ? { sort: sort.id, desc: sort.desc } : {}),
  };
  return { search, setSearch, page, setPage, size, filters, setFilter, sort, setSort, params };
}
