import type { Database } from './database.types';
import { isMovingHoliday, movingHolidayDate, type MovingHoliday } from './holidays';

export type EventType = Database['public']['Enums']['event_type'];
export type DateType = Database['public']['Enums']['date_type'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Parses a yyyy-MM-dd value as a local calendar date (no UTC shift). */
export function parseDateOnly(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function toDateOnly(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function startOfToday(): Date {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return t;
}

/** What it takes to know when a date next comes round. */
export interface DatedEvent {
  date_value: string | null;
  date_type: DateType;
  event_type?: EventType;
  /** Whose Mother's Day and Father's Day to use; see holidays.ts. */
  country?: string | null;
}

/** The day this date falls on in a given year. One-off dates only have the one. */
export function occurrenceInYear(event: DatedEvent, year: number): Date {
  const date = parseDateOnly(event.date_value!);
  if (event.date_type !== 'recurring_annual') return date;
  // Mother's Day and Father's Day move, so the stored day is never used.
  if (isMovingHoliday(event.event_type)) return movingHolidayDate(event.event_type, year, event.country);
  return new Date(year, date.getMonth(), date.getDate());
}

/** Next occurrence on or after `now`'s calendar day; recurring dates roll forward to this or next year. */
export function getNextOccurrence(event: DatedEvent, now: Date = new Date()): Date {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const next = occurrenceInYear(event, today.getFullYear());
  if (event.date_type !== 'recurring_annual' || next >= today) return next;
  return occurrenceInYear(event, today.getFullYear() + 1);
}

export function getDaysUntil(event: DatedEvent): number {
  const diff = getNextOccurrence(event).getTime() - startOfToday().getTime();
  return Math.round(diff / 86_400_000);
}

export function describeDaysUntil(days: number): string {
  if (days < 0) return `${Math.abs(days)} days ago`;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 14) return `In ${days} days`;
  if (days < 60) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30)} months`;
}

/**
 * Midday on the same calendar day. Use it whenever a date leaves JavaScript (text
 * formatting, native date pickers). Hermes applies today's UTC offset to every year,
 * but iOS uses the offset of the time, which was different in 1904 (our "year
 * unknown") in places like Bangkok, Madrid and Dublin. Midnight then lands on the
 * day before; midday is hours clear of it either way.
 */
export function atMidday(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
}

/** Formats a calendar date in the phone's language, always on the right day. */
export function formatDate(date: Date, options: Intl.DateTimeFormatOptions): string {
  return atMidday(date).toLocaleDateString(undefined, options);
}

export function formatDayMonth(date: Date): string {
  return formatDate(date, { day: 'numeric', month: 'short' });
}

export function formatLongDate(date: Date): string {
  return formatDate(date, { weekday: 'short', day: 'numeric', month: 'long' });
}

/**
 * Stored birth year meaning "year unknown". A leap year, so 29 February fits.
 * Shared with the web app and server: any year at or before it is unknown.
 */
export const UNKNOWN_BIRTH_YEAR = 1904;

export function isBirthYearUnknown(birthday: string): boolean {
  return parseDateOnly(birthday).getFullYear() <= UNKNOWN_BIRTH_YEAR;
}

/** The same month and day with the year marked unknown. */
export function withUnknownYear(birthday: string): string {
  return `${UNKNOWN_BIRTH_YEAR}${birthday.slice(4, 10)}`;
}

/** Age the person turns on their next birthday, or null when the year is unknown. */
export function upcomingAge(birthday: string): number | null {
  if (isBirthYearUnknown(birthday)) return null;
  return getNextOccurrence({ date_value: birthday, date_type: 'recurring_annual' }).getFullYear() - parseDateOnly(birthday).getFullYear();
}

function nextFixed(builder: (year: number) => string): string {
  const today = startOfToday();
  const thisYear = builder(today.getFullYear());
  return parseDateOnly(thisYear) < today ? builder(today.getFullYear() + 1) : thisYear;
}

function nextMoving(holiday: MovingHoliday, country?: string | null): string {
  return nextFixed((y) => toDateOnly(movingHolidayDate(holiday, y, country)));
}

export interface EventTypeMeta {
  label: string;
  emoji: string;
  buildTitle: (personName: string | null) => string;
  /** Next date for holidays that fall on a set day; null when the user picks. */
  getDefaultDate: (country?: string | null) => string | null;
  fixedDate: boolean;
  autoTitle: boolean;
}

/** Mirrors src/lib/eventTypeMeta.ts in the web app. */
export const EVENT_TYPE_META: Record<EventType, EventTypeMeta> = {
  birthday: {
    label: 'Birthday',
    emoji: '🎂',
    buildTitle: (n) => (n ? `${n}'s Birthday` : 'Birthday'),
    getDefaultDate: () => null,
    fixedDate: false,
    autoTitle: true,
  },
  anniversary: {
    label: 'Anniversary',
    emoji: '💍',
    buildTitle: (n) => (n ? `Anniversary with ${n}` : 'Anniversary'),
    getDefaultDate: () => null,
    fixedDate: false,
    autoTitle: true,
  },
  christmas: {
    label: 'Christmas',
    emoji: '🎄',
    buildTitle: (n) => (n ? `Christmas with ${n}` : 'Christmas'),
    getDefaultDate: () => nextFixed((y) => `${y}-12-25`),
    fixedDate: true,
    autoTitle: true,
  },
  mothers_day: {
    label: "Mother's Day",
    emoji: '💐',
    buildTitle: (n) => (n ? `Mother's Day for ${n}` : "Mother's Day"),
    getDefaultDate: (country) => nextMoving('mothers_day', country),
    fixedDate: true,
    autoTitle: true,
  },
  fathers_day: {
    label: "Father's Day",
    emoji: '👔',
    buildTitle: (n) => (n ? `Father's Day for ${n}` : "Father's Day"),
    getDefaultDate: (country) => nextMoving('fathers_day', country),
    fixedDate: true,
    autoTitle: true,
  },
  valentines: {
    label: "Valentine's Day",
    emoji: '💝',
    buildTitle: (n) => (n ? `Valentine's with ${n}` : "Valentine's Day"),
    getDefaultDate: () => nextFixed((y) => `${y}-02-14`),
    fixedDate: true,
    autoTitle: true,
  },
  custom: {
    label: 'Something else',
    emoji: '✨',
    buildTitle: () => '',
    getDefaultDate: () => null,
    fixedDate: false,
    autoTitle: false,
  },
};

export const EVENT_TYPES_ORDER: EventType[] = [
  'birthday',
  'anniversary',
  'christmas',
  'mothers_day',
  'fathers_day',
  'valentines',
  'custom',
];

/**
 * The best birthday we know for a date's person: their profile's birthday, or
 * the birthday date itself when the profile field was never filled in.
 */
export function birthdayFor(event: {
  event_type: EventType;
  date_value: string | null;
  person?: { birthday: string | null } | null;
}): string | null {
  return event.person?.birthday ?? (event.event_type === 'birthday' ? event.date_value : null);
}
