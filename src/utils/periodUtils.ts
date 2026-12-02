import type { TimeFilter, Transaction } from '../types';

export const MONTH_NAMES_SHORT = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'
];

export const MONTH_NAMES_LONG = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export const DAY_NAMES_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export const FLOW_FILTER_OPTIONS: { key: TimeFilter; label: string }[] = [
  { key: 'daily', label: 'Día' },
  { key: 'weekly', label: 'Semana' },
  { key: 'monthly', label: 'Mes' },
  { key: 'yearly', label: 'Año' }
];

export interface PeriodRange {
  start: Date;
  end: Date;
  label: string;
}

/**
 * Returns local Monday (00:00:00.000) through Sunday (23:59:59.999) bounds
 * for the calendar week containing `baseDate`.
 */
export function getWeekBounds(baseDate: Date): { monday: Date; sunday: Date } {
  const day = baseDate.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + diffToMonday,
    0, 0, 0, 0
  );
  const sunday = new Date(
    monday.getFullYear(),
    monday.getMonth(),
    monday.getDate() + 6,
    23, 59, 59, 999
  );
  return { monday, sunday };
}

/**
 * Formats a concise label for a Monday-Sunday week span.
 */
export function formatWeekRangeLabel(monday: Date, sunday: Date, includeYear = true): string {
  const mMonth = MONTH_NAMES_SHORT[monday.getMonth()];
  const sMonth = MONTH_NAMES_SHORT[sunday.getMonth()];
  const yearSuffix = includeYear ? `, ${sunday.getFullYear()}` : '';

  if (monday.getMonth() === sunday.getMonth()) {
    return `${monday.getDate()} - ${sunday.getDate()} ${sMonth}${yearSuffix}`;
  }
  return `${monday.getDate()} ${mMonth} - ${sunday.getDate()} ${sMonth}${yearSuffix}`;
}

/**
 * Computes exact start/end bounds and display label for a single day, week, month, or year.
 */
export function getSinglePeriodRange(
  filter: TimeFilter,
  offset = 0,
  referenceDate: Date = new Date()
): PeriodRange {
  if (filter === 'daily') {
    const target = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() + offset
    );
    const start = new Date(target.getFullYear(), target.getMonth(), target.getDate(), 0, 0, 0, 0);
    const end = new Date(target.getFullYear(), target.getMonth(), target.getDate(), 23, 59, 59, 999);
    const datePart = `${target.getDate()} ${MONTH_NAMES_SHORT[target.getMonth()]}`;

    let label: string;
    if (offset === 0) {
      label = `Hoy, ${datePart}`;
    } else if (offset === -1) {
      label = `Ayer, ${datePart}`;
    } else if (offset === 1) {
      label = `Mañana, ${datePart}`;
    } else {
      const yearPart = target.getFullYear() !== referenceDate.getFullYear() ? ` ${target.getFullYear()}` : '';
      label = `${DAY_NAMES_SHORT[target.getDay()]} ${datePart}${yearPart}`;
    }

    return { start, end, label };
  }

  if (filter === 'weekly') {
    const targetDate = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() + offset * 7
    );
    const { monday, sunday } = getWeekBounds(targetDate);
    const rangeLabel = formatWeekRangeLabel(monday, sunday, false);
    const yearSuffix = sunday.getFullYear() !== referenceDate.getFullYear() ? ` ${sunday.getFullYear()}` : '';
    const label = offset === 0 ? `Esta sem. (${rangeLabel})` : `Sem. ${rangeLabel}${yearSuffix}`;
    return { start: monday, end: sunday, label };
  }

  if (filter === 'monthly') {
    const targetMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + offset, 1);
    const year = targetMonth.getFullYear();
    const month = targetMonth.getMonth();
    const start = new Date(year, month, 1, 0, 0, 0, 0);
    const end = new Date(year, month + 1, 0, 23, 59, 59, 999);
    return {
      start,
      end,
      label: `${MONTH_NAMES_LONG[month]} ${year}`
    };
  }

  // 'yearly'
  const targetYear = referenceDate.getFullYear() + offset;
  const start = new Date(targetYear, 0, 1, 0, 0, 0, 0);
  const end = new Date(targetYear, 11, 31, 23, 59, 59, 999);
  return {
    start,
    end,
    label: `Año ${targetYear}`
  };
}

/**
 * Filters transactions whose timestamp falls within `[start, end]`.
 */
export function filterTransactionsInRange(
  transactions: Transaction[],
  start: Date,
  end: Date
): Transaction[] {
  return transactions.filter(t => {
    const d = new Date(t.date);
    if (isNaN(d.getTime())) return false;
    return d >= start && d <= end;
  });
}

/**
 * Formats a local Date as `YYYY-MM-DD` without UTC timezone shift.
 */
export function formatDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses `YYYY-MM-DD` strictly as local calendar midnight to avoid UTC-4 off-by-one shifts.
 */
export function parseLocalDateInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(year, monthIdx, day, 0, 0, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== monthIdx ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

const MS_PER_DAY = 86_400_000;

function toUtcDayStamp(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Computes integer day offset from `referenceDate` for a `YYYY-MM-DD` input string.
 */
export function getDayOffsetFromDateInput(
  value: string,
  referenceDate: Date = new Date()
): number | null {
  const parsed = parseLocalDateInput(value);
  if (!parsed) return null;
  return Math.round((toUtcDayStamp(parsed) - toUtcDayStamp(referenceDate)) / MS_PER_DAY);
}

/**
 * Computes integer calendar week (Monday-Sunday) offset from `referenceDate` for a `YYYY-MM-DD` input string.
 */
export function getWeekOffsetFromDateInput(
  value: string,
  referenceDate: Date = new Date()
): number | null {
  const parsed = parseLocalDateInput(value);
  if (!parsed) return null;
  const pickedMonday = getWeekBounds(parsed).monday;
  const refMonday = getWeekBounds(referenceDate).monday;
  return Math.round((toUtcDayStamp(pickedMonday) - toUtcDayStamp(refMonday)) / (7 * MS_PER_DAY));
}

/**
 * Computes integer month offset from `referenceDate` for a given year and 0-based month index.
 */
export function getMonthOffset(
  year: number,
  monthIndex: number,
  referenceDate: Date = new Date()
): number {
  return (year - referenceDate.getFullYear()) * 12 + (monthIndex - referenceDate.getMonth());
}

/**
 * Formats an explicit human-readable span showing the exact start and end calendar dates assigned.
 */
export function formatAssignedDateSpan(start: Date, end: Date): string {
  const sDay = start.getDate();
  const sMonth = MONTH_NAMES_SHORT[start.getMonth()];
  const sYear = start.getFullYear();

  const eDay = end.getDate();
  const eMonth = MONTH_NAMES_SHORT[end.getMonth()];
  const eYear = end.getFullYear();

  if (sYear === eYear && start.getMonth() === end.getMonth() && sDay === eDay) {
    return `${sDay} ${sMonth} ${sYear}`;
  }
  if (sYear === eYear && start.getMonth() === end.getMonth()) {
    return `Del ${sDay} al ${eDay} ${eMonth} ${eYear}`;
  }
  if (sYear === eYear) {
    return `Del ${sDay} ${sMonth} al ${eDay} ${eMonth} ${eYear}`;
  }
  return `Del ${sDay} ${sMonth} ${sYear} al ${eDay} ${eMonth} ${eYear}`;
}

/**
 * Builds an inclusive `[00:00:00.000 .. 23:59:59.999]` range from two `YYYY-MM-DD` strings.
 * Automatically swaps if `startDateStr > endDateStr` so the range is always valid.
 */
export function getCustomDateRange(
  startDateStr: string,
  endDateStr: string,
  fallbackDate: Date = new Date()
): PeriodRange {
  const fallbackDay = new Date(
    fallbackDate.getFullYear(),
    fallbackDate.getMonth(),
    fallbackDate.getDate()
  );
  const parsedStart = parseLocalDateInput(startDateStr) ?? fallbackDay;
  const parsedEnd = parseLocalDateInput(endDateStr) ?? parsedStart;

  const [orderedStart, orderedEnd] =
    parsedStart.getTime() <= parsedEnd.getTime()
      ? [parsedStart, parsedEnd]
      : [parsedEnd, parsedStart];

  const start = new Date(
    orderedStart.getFullYear(),
    orderedStart.getMonth(),
    orderedStart.getDate(),
    0, 0, 0, 0
  );
  const end = new Date(
    orderedEnd.getFullYear(),
    orderedEnd.getMonth(),
    orderedEnd.getDate(),
    23, 59, 59, 999
  );

  return {
    start,
    end,
    label: formatAssignedDateSpan(start, end)
  };
}
