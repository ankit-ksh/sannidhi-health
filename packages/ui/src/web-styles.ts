import { useEffect } from 'react';
import { Platform } from 'react-native';

import { color } from './tokens';

/** Scrollbars from the design system: a thin, quiet thumb on a clear track. */
export const scrollbar = {
  size: 6,
  thumb: color.border,
  thumbHover: '#C9C3B6',
};

const CSS = `
* { scrollbar-width: thin; scrollbar-color: ${scrollbar.thumb} transparent; }
::-webkit-scrollbar { width: ${scrollbar.size}px; height: ${scrollbar.size}px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: ${scrollbar.thumb}; border-radius: 999px; }
::-webkit-scrollbar-thumb:hover { background: ${scrollbar.thumbHover}; }
::-webkit-scrollbar-corner { background: transparent; }
`;

/** Adds the design system's page-wide CSS on the web once (no effect on phones). */
export function useWebStyles() {
  useEffect(() => {
    if (Platform.OS !== 'web' || document.getElementById('sannidhi-ds')) return;
    const style = document.createElement('style');
    style.id = 'sannidhi-ds';
    style.textContent = CSS;
    document.head.appendChild(style);
  }, []);
}
