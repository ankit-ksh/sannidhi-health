import { useMemo } from "react";

import { LOCALE, useLanguage } from "@/i18n";

export const DAY_KEYS = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
] as const;
export const TOPIC_KEYS = [
  "sleep",
  "medicines",
  "mood",
  "anxiety",
  "memory",
  "appetite",
  "loneliness",
] as const;
export const CALL_LANGUAGES = [
  "hi-IN",
  "en-IN",
  "mr-IN",
  "gu-IN",
  "ta-IN",
  "bn-IN",
] as const;

/** A language typed in by name ("Bhojpuri") rather than one of the list. */
export const isOtherLanguage = (code: string) =>
  !(CALL_LANGUAGES as readonly string[]).includes(code);

/** Calls are planned in Indian time, so times show in IST whatever the device is set to. */
const TZ = "Asia/Kolkata";
const istParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function ist(d: Date) {
  const p = Object.fromEntries(
    istParts.formatToParts(d).map((x) => [x.type, x.value]),
  );
  return {
    day: `${p.year}-${p.month}-${p.day}`,
    hour: Number(p.hour),
    minute: Number(p.minute),
  };
}
const dayNumber = (d: Date) =>
  Date.parse(`${ist(d).day}T00:00:00Z`) / 86_400_000;

/** A calendar day in India as YYYY-MM-DD, `back` days before today. */
export function istDay(back = 0): string {
  return ist(new Date(Date.now() - back * 86_400_000)).day;
}
/** Noon in India on a YYYY-MM-DD day, so formatting never slips a day. */
const noon = (ymd: string) => new Date(`${ymd}T12:00:00+05:30`);

/** Dates, times, days and topics in the viewer's language. */
export function useFormat() {
  const { lang, t } = useLanguage();
  return useMemo(() => {
    const locale = LOCALE[lang];
    // Hindi's short months ("नव॰") read like a degree sign, so Hindi uses full month names.
    const month = lang === "hi" ? "long" : "short";
    const dateFmt = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month,
      timeZone: TZ,
    });
    const timeFmt = new Intl.DateTimeFormat(locale, {
      hour: "numeric",
      minute: "2-digit",
      timeZone: TZ,
    });
    // Hindi says the part of the day ("शाम 8:00"), not am/pm.
    const clock = (d: Date) => {
      if (lang !== "hi") return timeFmt.format(d);
      const { hour: h, minute } = ist(d);
      const part =
        h >= 4 && h < 12
          ? "सुबह"
          : h >= 12 && h < 16
            ? "दोपहर"
            : h >= 16 && h < 20
              ? "शाम"
              : "रात";
      return `${part} ${h % 12 || 12}:${String(minute).padStart(2, "0")} बजे`;
    };
    const weekdayFmt = new Intl.DateTimeFormat(locale, {
      weekday: "long",
      timeZone: TZ,
    });
    const monthFmt = new Intl.DateTimeFormat(locale, { month, timeZone: TZ });
    const monthYearFmt = new Intl.DateTimeFormat(locale, {
      month,
      year: "numeric",
      timeZone: TZ,
    });
    const fullDateFmt = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month,
      year: "numeric",
      timeZone: TZ,
    });

    const relativeDay = (iso: string) => {
      const d = new Date(iso);
      const days = Math.round(dayNumber(d) - dayNumber(new Date()));
      const time = clock(d);
      if (days === 0) return t.time.today(time);
      if (days === 1) return t.time.tomorrow(time);
      if (days === -1) return t.time.yesterday(time);
      if (days > 1 && days < 7) return t.time.other(weekdayFmt.format(d), time);
      return t.time.other(dateFmt.format(d), time);
    };

    // A plan time like "20:00" is already IST: build that instant in IST.
    const time12 = (hhmm: string) =>
      clock(new Date(`2026-01-01T${hhmm}:00+05:30`));

    return {
      relativeDay,
      time12,
      shortDate: (iso: string) => dateFmt.format(new Date(iso)),
      /** For YYYY-MM-DD days: "29 Nov", "Nov", "Nov 2026", "29 Nov 2026". */
      dayLabel: (ymd: string) => dateFmt.format(noon(ymd)),
      monthLabel: (ymd: string) => monthFmt.format(noon(ymd)),
      monthYear: (ymd: string) => monthYearFmt.format(noon(ymd)),
      fullDate: (ymd: string) => fullDateFmt.format(noon(ymd)),
      day: (d: string) => (t.day as Record<string, string>)[d] ?? d,
      topic: (k: string) => (t.topic as Record<string, string>)[k] ?? k,
      callLanguage: (code: string) => t.callLanguage[code] ?? code,
    };
  }, [lang, t]);
}
