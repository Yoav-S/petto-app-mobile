import { t } from '@/i18n';
import { formatRelativeAgo } from '@/utils/localeFormat';

/** Mongo sometimes sends UTC without a Z. Treat that as UTC, not local time. */
function parseUtc(iso: string): Date {
  const trimmed = iso.trim();
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) return new Date(trimmed);
  return new Date(`${trimmed}Z`);
}

function clock(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Seconds, minutes, and hours on the same day.
 * The previous calendar day is "Yesterday 10:05".
 * Weeks / months / years use locale relative forms
 * (HE: "פורסם לפני חודשיים", "פורסם לפני שנתיים").
 * Older than a few years falls back to the real date and time.
 */
export function postedLabel(iso: string, now = new Date()): string {
  const then = parseUtc(iso);
  if (Number.isNaN(then.getTime())) return '';

  const posted = (unit: Parameters<typeof formatRelativeAgo>[1], count: number) =>
    `${t('business.posted')} ${formatRelativeAgo(count, unit)}`;

  const diffSec = Math.max(0, Math.round((now.getTime() - then.getTime()) / 1000));
  if (diffSec < 1) return t('business.just_now');
  if (diffSec < 60) return posted('second', diffSec);

  const minutes = Math.floor(diffSec / 60);
  if (minutes < 60) return posted('minute', minutes);

  const dayDiff = Math.round((startOfDay(now) - startOfDay(then)) / 86400000);
  if (dayDiff === 1) return `${t('common.yesterday')} ${clock(then)}`;
  if (dayDiff <= 0) {
    const hours = Math.max(1, Math.floor(minutes / 60));
    return posted('hour', hours);
  }
  if (dayDiff < 7) return posted('day', dayDiff);

  const weeks = Math.round(dayDiff / 7);
  if (dayDiff < 30) return posted('week', Math.max(1, weeks));

  const months = Math.round(dayDiff / 30);
  if (dayDiff < 365) return posted('month', Math.max(1, months));

  const years = Math.max(1, Math.round(dayDiff / 365));
  if (years <= 5) return posted('year', years);

  const day = String(then.getDate()).padStart(2, '0');
  const month = String(then.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${then.getFullYear()} ${clock(then)}`;
}
