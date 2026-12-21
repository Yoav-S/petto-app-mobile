import { formatDisplayDate, formatDisplayHourMinute } from '@/utils/calendar';

/** Local date + time for a report, using the same DD.MM.YY clock as the rest of the app. */
export function formatLostFoundWhen(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${formatDisplayDate(date)}, ${formatDisplayHourMinute(date.getHours(), date.getMinutes())}`;
}
