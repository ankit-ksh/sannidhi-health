const DAY_LABEL: Record<string, string> = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun',
};
export const DAY_KEYS = Object.keys(DAY_LABEL);
export const dayLabel = (d: string) => DAY_LABEL[d] ?? d;

export const TOPIC_LABEL: Record<string, string> = {
  sleep: 'Sleep',
  medicines: 'Medicines',
  mood: 'Mood',
  anxiety: 'Anxiety',
  memory: 'Memory',
  appetite: 'Appetite',
  loneliness: 'Loneliness',
};
export const TOPIC_KEYS = Object.keys(TOPIC_LABEL);

export const LANGUAGE_LABEL: Record<string, string> = {
  'hi-IN': 'Hindi',
  'en-IN': 'English',
  'mr-IN': 'Marathi',
  'ta-IN': 'Tamil',
  'bn-IN': 'Bengali',
};

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });
const weekdayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long' });

export function shortDate(iso: string) {
  return dateFmt.format(new Date(iso));
}

export function relativeDay(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const days = Math.round(
    (new Date(d.toDateString()).getTime() - new Date(today.toDateString()).getTime()) / 86_400_000,
  );
  if (days === 0) return `Today, ${timeFmt.format(d)}`;
  if (days === 1) return `Tomorrow, ${timeFmt.format(d)}`;
  if (days === -1) return `Yesterday, ${timeFmt.format(d)}`;
  if (days > 1 && days < 7) return `${weekdayFmt.format(d)}, ${timeFmt.format(d)}`;
  return `${dateFmt.format(d)}, ${timeFmt.format(d)}`;
}

export function time12(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return timeFmt.format(d);
}
