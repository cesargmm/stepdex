import { formatNumber } from '@/theme/kitConfig';

/** Days are kept as YYYY-MM-DD and shown as DD-MM-YYYY, in both languages. */
const two = (value: number) => String(value).padStart(2, '0');

/** The phone's own calendar day of an instant. */
export function dayOf(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const formatDay = (day: string): string => day.split('-').reverse().join('-');
export const formatDate = (at: number): string => formatDay(dayOf(at));

export function formatTime(at: number): string {
  const date = new Date(at);
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** With the games' own sign. */
export const formatMoney = (amount: number): string => `${formatNumber(amount, 0)} ₽`;

/** The time today, the date on any other day. */
export const formatWhen = (at: number, now: number): string => (dayOf(at) === dayOf(now) ? formatTime(at) : formatDate(at));
