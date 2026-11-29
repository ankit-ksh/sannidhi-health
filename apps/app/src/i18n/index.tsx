import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { UiTextProvider, type UiText } from '@sannidhi/ui';
import { setApiLanguage } from '@/lib/api';
import { getItem, setItem } from '@/lib/storage';

import { en, type Dict } from './en';
import { hi } from './hi';

/**
 * One language at a time, everywhere: chosen on first open, changed in Settings,
 * remembered on the device, and sent to the API so server text matches.
 *
 * Every language the app speaks. To add one: write its dictionary (typed as Dict, so
 * nothing can be missing), add a line here, and teach the API the same code.
 */
const REGISTRY = {
  hi: { name: 'हिंदी', locale: 'hi-IN', dict: hi },
  en: { name: 'English', locale: 'en-IN', dict: en },
} satisfies Record<string, { name: string; locale: string; dict: Dict }>;

export type Lang = keyof typeof REGISTRY;
/** In the order people see them. Each name is written in its own script. */
export const LANGUAGES = (Object.keys(REGISTRY) as Lang[]).map((code) => ({
  code,
  name: REGISTRY[code].name,
}));
/** Intl locale for dates and times. */
export const LOCALE = Object.fromEntries(
  Object.entries(REGISTRY).map(([code, l]) => [code, l.locale]),
) as Record<Lang, string>;
const KEY = 'sannidhi.lang';
const isLang = (v: string | null): v is Lang => !!v && v in REGISTRY;

interface LanguageState {
  /** null until the person has chosen. */
  chosen: Lang | null;
  lang: Lang;
  t: Dict;
  setLang: (lang: Lang) => void;
}

const LanguageContext = createContext<LanguageState | null>(null);

function load(): Lang | null {
  const saved = getItem(KEY);
  return isLang(saved) ? saved : null;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<Lang | null>(() => {
    const saved = load();
    setApiLanguage(saved ?? 'en');
    return saved;
  });
  const lang = chosen ?? 'en';
  const t = REGISTRY[lang].dict;

  const setLang = useCallback(
    (next: Lang) => {
      setItem(KEY, next);
      setApiLanguage(next);
      setChosen(next);
      void queryClient.invalidateQueries(); // server text (reasons, summaries) follows
    },
    [queryClient],
  );

  const ui = useMemo<UiText>(
    () => ({
      appName: t.appName,
      loading: t.common.loading,
      error: t.common.error,
      tryAgain: t.common.tryAgain,
      cancel: t.common.cancel,
      close: t.common.close,
      home: t.common.home,
      back: t.common.back,
      expand: t.nav.expand,
      collapse: t.nav.collapse,
      status: t.status,
      statusA11y: t.statusA11y,
      newCount: t.common.newCount,
      ...t.list,
    }),
    [t],
  );

  const value = useMemo(() => ({ chosen, lang, t, setLang }), [chosen, lang, t, setLang]);
  return (
    <LanguageContext.Provider value={value}>
      <UiTextProvider value={ui}>{children}</UiTextProvider>
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageState {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}

/** The current dictionary: `const t = useT(); t.alerts.title`. */
export function useT(): Dict {
  return useLanguage().t;
}
