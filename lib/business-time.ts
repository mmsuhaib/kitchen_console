// THE BUSINESS TIMEZONE, in one place.
//
// The database stores every time in UTC. A "business day" (used by the queue's
// date filter and the daily report) means one calendar day in the restaurant's
// own timezone. Kolkata time is UTC+05:30 all year (no daylight saving), so a
// business day "2026-12-26" runs from 2026-12-25 18:30 UTC to 2026-12-26 18:30 UTC.
export const BUSINESS_TIME_ZONE = "Asia/Kolkata";
const BUSINESS_UTC_OFFSET = "+05:30"; // must match BUSINESS_TIME_ZONE

const DAY_MS = 24 * 60 * 60 * 1000;

// The business date (YYYY-MM-DD) that a moment falls on, in the business timezone.
export function businessDateOf(moment: Date): string {
  // en-CA formats dates as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE }).format(moment);
}

// Turns a business date like "2026-12-26" into the UTC range it covers:
// start is included, end is not. Returns null for anything that is not a real date.
export function businessDayRange(date: string): { start: Date; end: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  const start = new Date(`${date}T00:00:00${BUSINESS_UTC_OFFSET}`);
  if (Number.isNaN(start.getTime())) return null;

  // JavaScript quietly turns "2026-02-30" into 2 March, so convert back and
  // compare: a real date comes back unchanged.
  if (businessDateOf(start) !== date) return null;

  return { start, end: new Date(start.getTime() + DAY_MS) };
}
