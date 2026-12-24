import { parseDateOnly, toDateOnly } from './dates';

/**
 * What you've done about one occurrence of a date (this year's birthday, say):
 * marked it done, or snoozed it until a day. Keyed by occurrence, so next
 * year's birthday starts fresh.
 */
export type HandledEntry = { done?: true; until?: string };
/** `${eventId}@${yyyy-MM-dd occurrence}` → entry. */
export type HandledMap = Record<string, HandledEntry>;

export const handledKey = (eventId: string, occurrence: Date | string) =>
  `${eventId}@${typeof occurrence === 'string' ? occurrence.slice(0, 10) : toDateOnly(occurrence)}`;

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Hidden from Today: done, or snoozed until a day that hasn't come yet. */
export function isHandled(entry: HandledEntry | undefined, now: Date = new Date()): boolean {
  if (!entry) return false;
  if (entry.done) return true;
  return !!entry.until && parseDateOnly(entry.until) > dayStart(now);
}

/** Forgets occurrences that have passed and snoozes that have run out. */
export function pruneHandled(map: HandledMap, now: Date = new Date()): HandledMap {
  const today = dayStart(now);
  const next: HandledMap = {};
  for (const [key, entry] of Object.entries(map)) {
    const occurrence = parseDateOnly(key.slice(key.lastIndexOf('@') + 1));
    if (occurrence < today) continue;
    if (!entry.done && entry.until && parseDateOnly(entry.until) <= today) continue;
    next[key] = entry;
  }
  return next;
}

/** Snooze to tomorrow, never past the day itself. Null when there's no later day to move to. */
export function snoozeUntil(occurrence: Date, now: Date = new Date()): string | null {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return tomorrow <= dayStart(occurrence) ? toDateOnly(tomorrow) : null;
}
