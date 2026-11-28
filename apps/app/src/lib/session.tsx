import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import { setDemoUser, type User } from './api';
import { getItem, setItem } from './storage';

/**
 * Demo sign-in for Round 2: pick a person from the seeded users.
 * Logto replaces this later; screens only depend on `useSession()`.
 */
const KEY = 'sannidhi.demoUser';

interface Session {
  user: User | null;
  signIn: (user: User) => void;
  signOut: () => void;
}

const SessionContext = createContext<Session | null>(null);

function load(): User | null {
  try {
    const raw = getItem(KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function save(user: User | null) {
  setItem(KEY, user ? JSON.stringify(user) : null);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(() => {
    const restored = load();
    setDemoUser(restored?.id ?? null);
    return restored;
  });

  const signIn = useCallback(
    (next: User) => {
      setDemoUser(next.id);
      save(next);
      queryClient.clear(); // never show one person's data to another
      setUser(next);
    },
    [queryClient],
  );

  const signOut = useCallback(() => {
    setDemoUser(null);
    save(null);
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  return (
    <SessionContext.Provider value={{ user, signIn, signOut }}>{children}</SessionContext.Provider>
  );
}

export function useSession(): Session {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

export function homeFor(role: User['role']) {
  if (role === 'care_lead') return '/lead' as const;
  if (role === 'care_circle') return '/circle' as const;
  return '/me' as const;
}
