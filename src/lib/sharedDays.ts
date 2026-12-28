import type { EventType } from './dates';

/**
 * Christmas, Mother's Day, Father's Day and Valentine's Day fall on one day
 * for everyone, so five people make one Christmas, not five. Pure for tests.
 */
export const SHARED_DAY_TYPES: readonly EventType[] = ['christmas', 'mothers_day', 'fathers_day', 'valentines'];

export function isSharedDay(type: EventType | string | null | undefined): boolean {
  return SHARED_DAY_TYPES.includes(type as EventType);
}

/** "Mam", "Mam and Dad", "Mam, Dad and Naomi", "Mam, Dad, Naomi and 2 more". */
export function joinNames(names: string[], max = 3): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length > max) return `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export type DayGroup<T> = { key: string; events: T[] };

type Groupable = { id: string; event_type: EventType; daysUntil: number; person_id?: string | null };

/**
 * Folds dates for the same shared day into one group, in the place of its
 * first date. Everything else stays in a group of its own. With `birthdays`,
 * different people born on the same day share a group too; screens want that,
 * reminders and the widget keep each birthday separate.
 */
export function groupSharedDays<T extends Groupable>(events: T[], { birthdays = false }: { birthdays?: boolean } = {}): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  const shared = new Map<string, DayGroup<T>>();
  for (const e of events) {
    const sharedBirthday = birthdays && e.event_type === 'birthday' && !!e.person_id;
    if (!isSharedDay(e.event_type) && !sharedBirthday) {
      groups.push({ key: e.id, events: [e] });
      continue;
    }
    const key = `${e.event_type}:${e.daysUntil}`;
    const existing = shared.get(key);
    if (existing) {
      // The same person's birthday entered twice isn't a shared birthday.
      if (sharedBirthday && existing.events.some((x) => x.person_id === e.person_id)) groups.push({ key: e.id, events: [e] });
      else existing.events.push(e);
    } else {
      const group = { key, events: [e] };
      shared.set(key, group);
      groups.push(group);
    }
  }
  return groups;
}

/** How many days ahead an occasion earns the banner on Today. */
export const BANNER_DAYS = 7;

const hasSeveralPeople = (g: DayGroup<Groupable>) => new Set(g.events.flatMap((e) => (e.person_id ? [e.person_id] : []))).size > 1;

/**
 * The one occasion to put in the banner: the nearest day two or more people
 * share, from a week out. None while a shared day is today or tomorrow, as
 * that already has the big card. Expects groups in date order.
 */
export function pickBanner<T extends Groupable>(groups: DayGroup<T>[]): DayGroup<T> | null {
  const next = groups.find(hasSeveralPeople);
  const days = next?.events[0].daysUntil ?? Infinity;
  return next && days > 1 && days <= BANNER_DAYS ? next : null;
}

/** What to call a group: the date's own title, "Christmas", or "Mam and Craig's birthdays". */
export function groupTitle(events: { title: string; event_type: EventType }[], names: string[], label: string): string {
  if (events.length === 1) return events[0].title;
  return events[0].event_type === 'birthday' ? `${joinNames(names)}'s birthdays` : label;
}
