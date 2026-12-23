/** Dates are "YYYY-MM-DD" and times "YYYY-MM-DDTHH:MM", always Bangladesh time, which has no clock changes. */
const ZONE = '+06:00';
export const instant = (local: string) => new Date(`${local.length > 10 ? local : `${local}T23:59`}:00${ZONE}`);
export const localNow = (now = new Date()) => new Date(now.getTime() + 6 * 3600_000).toISOString().slice(0, 16);
export const hoursFromNow = (hours: number, now = new Date()) => localNow(new Date(now.getTime() + hours * 3600_000));
export const addDays = (date: string, days: number) => new Date(Date.parse(date.slice(0, 10)) + days * 86400_000).toISOString().slice(0, 10);
export function show(local: string): string {
  const date = instant(local);
  if (Number.isNaN(date.getTime())) return local;
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dhaka' });
  return local.length > 10 ? `${day}, ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' })}` : day;
}

export function timeLeft(due: Date, now = new Date()): string {
  const hours = Math.floor((due.getTime() - now.getTime()) / 3600_000);
  if (hours < 0) return '';
  if (hours < 1) return 'less than an hour left';
  return hours < 48 ? `${hours} ${hours === 1 ? 'hour' : 'hours'} left` : `${Math.floor(hours / 24)} days left`;
}

const parts = (date: string) => date.slice(0, 10).split('-').map(Number);
/** Years, months and days from one date to another. */
export function between(from: string, to: string) {
  const [y1, m1, d1] = parts(from), [y2, m2, d2] = parts(to);
  const last = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  let months = (y2 - y1) * 12 + m2 - m1;
  // A month is complete on the same day, or on the last day of a shorter month.
  if (d2 < Math.min(d1, last(y2, m2))) months--;
  const y = y1 + Math.floor((m1 - 1 + months) / 12), m = ((m1 - 1 + months) % 12 + 12) % 12 + 1;
  const reached = Date.UTC(y, m - 1, Math.min(d1, last(y, m)));
  return { years: Math.trunc(months / 12), months: months % 12, days: Math.round((Date.UTC(y2, m2 - 1, d2) - reached) / 86400_000) };
}
