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

/**
 * Folds dates for the same shared day into one group, in the place of its
 * first date. Everything else stays in a group of its own.
 */
export function groupSharedDays<T extends { id: string; event_type: EventType; daysUntil: number }>(events: T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  const shared = new Map<string, DayGroup<T>>();
  for (const e of events) {
    if (!isSharedDay(e.event_type)) {
      groups.push({ key: e.id, events: [e] });
      continue;
    }
    const key = `${e.event_type}:${e.daysUntil}`;
    const existing = shared.get(key);
    if (existing) existing.events.push(e);
    else {
      const group = { key, events: [e] };
      shared.set(key, group);
      groups.push(group);
    }
  }
  return groups;
}
