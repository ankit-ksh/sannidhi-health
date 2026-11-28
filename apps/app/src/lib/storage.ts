/** Small key-value storage for the signed-in demo user. Web: localStorage. */
export function getItem(key: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(key);
}

export function setItem(key: string, value: string | null) {
  if (typeof localStorage === 'undefined') return;
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
}
