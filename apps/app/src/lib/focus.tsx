import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/**
 * Full-screen ("focus") mode: a screen can ask the shell to hide the sidebar and tabs,
 * e.g. the call when the member wants nothing else on screen. Off by default.
 */
interface Focus {
  focused: boolean;
  setFocused: (on: boolean) => void;
}

const FocusContext = createContext<Focus>({ focused: false, setFocused: () => {} });

export function FocusProvider({ children }: { children: ReactNode }) {
  const [focused, setFocused] = useState(false);
  return <FocusContext.Provider value={{ focused, setFocused }}>{children}</FocusContext.Provider>;
}

export function useFocusMode() {
  return useContext(FocusContext);
}

/** Leaving the screen always brings the shell back. */
export function useExitFocusOnLeave() {
  const { setFocused } = useFocusMode();
  useEffect(() => () => setFocused(false), [setFocused]);
}
