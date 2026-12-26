import { describeDaysUntil, EVENT_TYPE_META, parseDateOnly, type DateType, type EventType } from './dates';
import { groupSharedDays, joinNames } from './sharedDays';

/**
 * Data for the home and lock screen widgets. Widgets can't run app code, so
 * every string is computed here; the widget only lays it out. Pure for tests.
 */

export interface WidgetItem {
  name: string;
  /** "Birthday", or the event title when there's no person. */
  label: string;
  /** "Today", "Tomorrow", "In 5 days"... */
  when: string;
  day: string;
  month: string;
  /** Within a week: drawn in the accent colour. */
  soon: boolean;
}

export interface WidgetProps {
  items: WidgetItem[];
}

export interface WidgetSourceEvent {
  title: string;
  date_value: string | null;
  date_type: DateType;
  event_type: EventType;
  personName: string | null;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function nextOccurrence(dateValue: string, dateType: DateType, from: Date): Date | null {
  const d = parseDateOnly(dateValue);
  if (dateType !== 'recurring_annual') return d >= from ? d : null;
  const next = new Date(from.getFullYear(), d.getMonth(), d.getDate());
  if (next < from) next.setFullYear(from.getFullYear() + 1);
  return next;
}

/** The next `limit` dates as seen on `day`. */
export function widgetPropsFor(events: WidgetSourceEvent[], day: Date, limit = 3): WidgetProps {
  const from = startOfDay(day);
  const dated = events
    .flatMap((e, i) => {
      if (!e.date_value) return [];
      const next = nextOccurrence(e.date_value, e.date_type, from);
      if (!next) return [];
      return [{ ...e, id: String(i), next, daysUntil: Math.round((next.getTime() - from.getTime()) / 86_400_000) }];
    })
    .sort((a, b) => a.daysUntil - b.daysUntil || a.title.localeCompare(b.title));
  const items = groupSharedDays(dated)
    .slice(0, limit)
    .map(({ events: [e, ...rest] }) => {
      const names = [e, ...rest].flatMap((x) => (x.personName ? [x.personName] : []));
      const shared = rest.length > 0;
      return {
        name: shared ? EVENT_TYPE_META[e.event_type].label : (e.personName ?? e.title),
        label: shared ? joinNames(names, 2) : e.personName ? (e.event_type === 'birthday' ? 'Birthday' : e.title) : 'Key date',
        when: describeDaysUntil(e.daysUntil),
        day: String(e.next.getDate()),
        month: MONTHS[e.next.getMonth()],
        soon: e.daysUntil <= 7,
      };
    });
  return { items };
}

/**
 * One timeline entry per midnight for the next `days` days, so "Tomorrow"
 * becomes "Today" overnight without the app being opened.
 */
export function widgetTimeline(events: WidgetSourceEvent[], now: Date = new Date(), days = 7): { date: Date; props: WidgetProps }[] {
  const entries = [{ date: now, props: widgetPropsFor(events, now) }];
  for (let i = 1; i <= days; i++) {
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    entries.push({ date: midnight, props: widgetPropsFor(events, midnight) });
  }
  return entries;
}
