import { getNextOccurrence } from '@/lib/dates';
import { readDeviceValue, useDeviceValue } from '@/lib/device-store';
import { handledKey, isHandled, pruneHandled, snoozeUntil, type HandledMap } from '@/lib/handled';
import { useAuth } from '@/providers/auth';

import type { FlakeyEvent } from './data';

const storeKey = (userId: string) => `flakey.handled.${userId}`;

/** For reminder planning outside React: the done and snoozed dates kept on this phone. */
export function readHandled(userId: string | null | undefined): HandledMap {
  return userId ? readDeviceValue<HandledMap>(storeKey(userId), {}) : {};
}

type Dated = Pick<FlakeyEvent, 'id' | 'date_value' | 'date_type'>;
const occurrenceOf = (e: Dated) => getNextOccurrence(e.date_value!, e.date_type);

/**
 * Swipe a date on Today to mark it done or snooze it to tomorrow. Kept on
 * this phone per occurrence, so next year's birthday comes round as usual.
 */
export function useHandled() {
  const userId = useAuth().user?.id;
  const [map, setMap, loaded] = useDeviceValue<HandledMap>(userId ? storeKey(userId) : undefined, {});
  const write = (key: string, entry: HandledMap[string] | null) => {
    const next = pruneHandled(map);
    if (entry) next[key] = entry;
    else delete next[key];
    setMap(next);
  };
  return {
    map,
    loaded,
    isHidden: (e: Dated) => !!e.date_value && isHandled(map[handledKey(e.id, occurrenceOf(e))]),
    /** Null when it's already the day (nothing later to snooze to). */
    canSnooze: (e: Dated) => !!e.date_value && snoozeUntil(occurrenceOf(e)) !== null,
    markDone: (e: Dated) => {
      if (!e.date_value) return;
      write(handledKey(e.id, occurrenceOf(e)), { done: true });
    },
    snooze: (e: Dated) => {
      if (!e.date_value) return;
      const until = snoozeUntil(occurrenceOf(e));
      if (until) write(handledKey(e.id, occurrenceOf(e)), { until });
    },
    undo: (e: Dated) => {
      if (!e.date_value) return;
      write(handledKey(e.id, occurrenceOf(e)), null);
    },
  };
}
