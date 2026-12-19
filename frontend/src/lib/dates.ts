/**
 * The day of a time the API sent (an ISO 8601 string), formatted as the browser's preferred
 * languages write dates. The day is the one in UTC, as everywhere in the API: its date filters and
 * monthly summaries count whole days in UTC, so a list filtered to a day shows that day here too.
 */
export function formatDate(
  time: string,
  locales: Intl.LocalesArgument = navigator.languages,
): string {
  return new Intl.DateTimeFormat(locales, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(time),
  );
}

/** A day as a date input holds it, "2026-12-19". */
export type Day = string;

/** Today in the user's time zone, as a date input holds it: the day they would write on a receipt. */
export function today(now: Date = new Date()): Day {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The day in UTC of a time the API sent, as a date input holds it; the day `formatDate` shows. */
export function dayOf(time: string): Day {
  return new Date(time).toISOString().slice(0, 10);
}

/** The time to send the API for a day: its start in UTC, which the API's lists count as that day. */
export function startOf(day: Day): string {
  return `${day}T00:00:00Z`;
}
