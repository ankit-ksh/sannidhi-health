/**
 * Design tokens. Elders first: large type, high contrast, generous touch targets.
 * Status is never colour alone: always colour + icon + word (see StatusBadge).
 */

export const color = {
  bg: '#F7F5F0',
  surface: '#FFFFFF',
  border: '#E3DFD5',
  text: '#1F1D1A',
  textMuted: '#5E5A52',
  primary: '#2F5D50', // calm deep green
  primaryText: '#FFFFFF',
  primarySoft: '#E3EEEA',
  focus: '#1D4ED8',
  danger: '#B42318',
} as const;

export const status = {
  green: { bg: '#E6F4EA', fg: '#1E5E2F', border: '#9ED1AC', icon: 'checkmark-circle', label: 'Doing okay', hi: 'Theek' },
  amber: { bg: '#FFF4DB', fg: '#7A4B00', border: '#F2C46D', icon: 'alert-circle', label: 'Needs attention', hi: 'Dhyan dein' },
  red: { bg: '#FDE7E5', fg: '#8A1C12', border: '#F3A59C', icon: 'warning', label: 'Urgent', hi: 'Turant' },
} as const;

export type Status = keyof typeof status;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const font = {
  small: 15,
  body: 18,
  large: 20,
  title: 24,
  hero: 32,
} as const;

/** Minimum touch target (WCAG / Material recommend >= 44-48). */
export const touch = 52;

/** Layout: one breakpoint keeps behaviour predictable across phone, tablet and desktop. */
export const layout = {
  /** At or above this width the app shows a sidebar instead of a top bar. */
  wide: 900,
  sidebar: 256,
  content: 960,
  /** Pages with side-by-side columns get more room. */
  contentWide: 1280,
  /** Columns sit side by side only when their container is at least this wide. */
  columns: 880,
} as const;
