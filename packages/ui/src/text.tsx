import { createContext, useContext, type ReactNode } from 'react';

import type { Status } from './tokens';

/**
 * The few words the design system shows itself. The app fills these from its own
 * dictionaries, so @sannidhi/ui never decides the language.
 */
export interface UiText {
  appName: string;
  loading: string;
  error: string;
  tryAgain: string;
  cancel: string;
  close: string;
  home: string;
  back: string;
  expand: string;
  collapse: string;
  status: Record<Status, string>;
  statusA11y: (label: string) => string;
  newCount: (label: string, n: number) => string;
  search: string;
  clearSearch: string;
  all: string;
  filter: string;
  filtersOn: (n: number) => string;
  clearFilters: string;
  range: (from: number, to: number, total: number) => string;
  previousPage: string;
  nextPage: string;
  noResults: string;
  sortBy: (column: string) => string;
}

const english: UiText = {
  appName: 'Sannidhi Health',
  loading: 'Loading…',
  error: 'Something went wrong.',
  tryAgain: 'Try again',
  cancel: 'Cancel',
  close: 'Close',
  home: 'Home',
  back: 'Back',
  expand: 'Expand sidebar',
  collapse: 'Collapse sidebar',
  status: { green: 'Doing okay', amber: 'Needs attention', red: 'Urgent' },
  statusA11y: (label) => `Status: ${label}`,
  newCount: (label, n) => `${label}, ${n} new`,
  search: 'Search',
  clearSearch: 'Clear search',
  all: 'All',
  filter: 'Filter',
  filtersOn: (n) => `Filter, ${n} on`,
  clearFilters: 'Clear filters',
  range: (from, to, total) => `${from}–${to} of ${total}`,
  previousPage: 'Previous page',
  nextPage: 'Next page',
  noResults: 'Nothing matches.',
  sortBy: (column) => `Sort by ${column}`,
};

const UiTextContext = createContext<UiText>(english);

export function UiTextProvider({ value, children }: { value: UiText; children: ReactNode }) {
  return <UiTextContext.Provider value={value}>{children}</UiTextContext.Provider>;
}

export function useUiText() {
  return useContext(UiTextContext);
}
