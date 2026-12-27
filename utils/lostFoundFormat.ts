import { t } from '@/i18n';
import { formatDisplayDate, formatDisplayHourMinute } from '@/utils/calendar';
import { formatRelativeAgo } from '@/utils/localeFormat';
import type { LostFoundKind, LostFoundReport } from '@/services/lostFound';

function parseUtc(iso: string): Date {
  const trimmed = iso.trim();
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) return new Date(trimmed);
  return new Date(`${trimmed}Z`);
}

/** Local date + time for a report, using the same DD.MM.YY clock as the rest of the app. */
export function formatLostFoundWhen(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = parseUtc(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${formatDisplayDate(date)}, ${formatDisplayHourMinute(date.getHours(), date.getMinutes())}`;
}

/** Card overlay: "Last seen · Dec 10, 16:30" from the real seen time. */
export function formatLostFoundSeenChip(kind: LostFoundKind, iso: string | null | undefined): string {
  if (!iso) return '';
  const date = parseUtc(iso);
  if (Number.isNaN(date.getTime())) return '';
  const month = date.toLocaleString(undefined, { month: 'short' });
  const stamp = `${month} ${date.getDate()}, ${formatDisplayHourMinute(date.getHours(), date.getMinutes())}`;
  const prefix = kind === 'lost' ? t('lostFound.last_seen_short') : t('lostFound.found_short');
  return `${prefix} · ${stamp}`;
}

/** Posted age on the card, from created_at. */
export function formatLostFoundPosted(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return '';
  const then = parseUtc(iso);
  if (Number.isNaN(then.getTime())) return '';
  const diffSec = Math.max(0, Math.round((now.getTime() - then.getTime()) / 1000));
  if (diffSec < 60) return t('business.just_now');
  const minutes = Math.floor(diffSec / 60);
  if (minutes < 60) return formatRelativeAgo(minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return formatRelativeAgo(hours, 'hour');
  const days = Math.floor(hours / 24);
  if (days < 7) return formatRelativeAgo(days, 'day');
  const weeks = Math.floor(days / 7);
  if (days < 30) return formatRelativeAgo(Math.max(1, weeks), 'week');
  const months = Math.floor(days / 30);
  if (days < 365) return formatRelativeAgo(Math.max(1, months), 'month');
  return formatRelativeAgo(Math.max(1, Math.floor(days / 365)), 'year');
}

export function lostFoundTitle(report: Pick<LostFoundReport, 'title' | 'pet_name' | 'kind'>): string {
  return report.title.trim() || report.pet_name.trim() || t(`lostFound.filter_${report.kind}`);
}
