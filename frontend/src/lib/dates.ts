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
