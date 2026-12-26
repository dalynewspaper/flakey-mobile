import { getNextOccurrence } from '@/lib/dates';
import { readDeviceValue, useDeviceValue } from '@/lib/device-store';
import { handledKey, isHandled, pruneHandled, snoozeUntil, type HandledEntry, type HandledMap } from '@/lib/handled';
import { useAuth } from '@/providers/auth';

import { saveHandled, syncKeys } from './account-sync';
import type { FlakeyEvent } from './data';

/** For reminder planning outside React: the done and snoozed dates as this phone knows them. */
export function readHandled(userId: string | null | undefined): HandledMap {
  return userId ? readDeviceValue<HandledMap>(syncKeys(userId).handled, {}) : {};
}

type Dated = Pick<FlakeyEvent, 'id' | 'date_value' | 'date_type' | 'event_type' | 'country'>;
const occurrenceOf = (e: Dated) => getNextOccurrence(e);

/**
 * Swipe a date on Today to mark it done or snooze it to tomorrow. Kept per
 * occurrence, so next year's birthday comes round as usual, and shared with
 * your other devices and your email and WhatsApp reminders. Takes several
 * dates at once for shared days like Christmas.
 */
export function useHandled() {
  const userId = useAuth().user?.id;
  const [map, , loaded] = useDeviceValue<HandledMap>(userId ? syncKeys(userId).handled : undefined, {});
  const write = (events: Dated[], entryFor: (e: Dated) => HandledEntry | null | undefined) => {
    if (!userId) return;
    const next = pruneHandled(readHandled(userId));
    const changes: Record<string, HandledEntry | null> = {};
    for (const e of events) {
      if (!e.date_value) continue;
      const entry = entryFor(e);
      if (entry === undefined) continue;
      const key = handledKey(e.id, occurrenceOf(e));
      changes[key] = entry;
      if (entry) next[key] = entry;
      else delete next[key];
    }
    saveHandled(userId, next, changes);
  };
  return {
    map,
    loaded,
    isHidden: (e: Dated) => !!e.date_value && isHandled(map[handledKey(e.id, occurrenceOf(e))]),
    /** False when it's already the day (nothing later to snooze to). */
    canSnooze: (e: Dated) => !!e.date_value && snoozeUntil(occurrenceOf(e)) !== null,
    markDone: (events: Dated[]) => write(events, () => ({ done: true })),
    snooze: (events: Dated[]) =>
      write(events, (e) => {
        const until = snoozeUntil(occurrenceOf(e));
        return until ? { until } : undefined;
      }),
    undo: (events: Dated[]) => write(events, () => null),
  };
}
