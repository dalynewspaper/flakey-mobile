import { toDateOnly } from './dates';
import type { HandledEntry, HandledMap } from './handled';
import { MAX_PINS } from './pins';

/**
 * Keeps pins and done/snoozed dates the same on every device. The phone's own
 * copy always answers first, so everything works offline; changes wait in
 * `pending` until the account has them. Pure (storage and network are passed
 * in) so the rules can be tested.
 */

export interface StatusRow {
  event_id: string;
  occurrence_date: string;
  status: string;
  snoozed_until: string | null;
}

/** Changes the account hasn't got yet. Null means undone. */
export type PendingHandled = Record<string, HandledEntry | null>;

export interface SyncStore {
  handled: HandledMap;
  pendingHandled: PendingHandled;
  pins: string[];
  pinsPending: boolean;
  /** False until this phone's older, local-only choices have been sent up once. */
  joined: boolean;
}

export interface SyncRemote {
  /** Resolves false when the account can never take this change (the date was deleted). */
  saveStatus: (row: StatusRow) => Promise<boolean>;
  clearStatus: (eventId: string, occurrence: string) => Promise<void>;
  loadStatuses: (fromDay: string) => Promise<StatusRow[]>;
  savePins: (ids: string[]) => Promise<void>;
  loadPins: () => Promise<string[]>;
}

export function splitKey(key: string): { eventId: string; occurrence: string } {
  const at = key.lastIndexOf('@');
  return { eventId: key.slice(0, at), occurrence: key.slice(at + 1) };
}

export function toRow(key: string, entry: HandledEntry): StatusRow {
  const { eventId, occurrence } = splitKey(key);
  return entry.done || !entry.until
    ? { event_id: eventId, occurrence_date: occurrence, status: 'done', snoozed_until: null }
    : { event_id: eventId, occurrence_date: occurrence, status: 'snoozed', snoozed_until: entry.until };
}

/** The account's statuses, with anything still waiting to be sent on top. */
export function mergeStatuses(rows: StatusRow[], pending: PendingHandled): HandledMap {
  const map: HandledMap = {};
  for (const r of rows) {
    const key = `${r.event_id}@${r.occurrence_date.slice(0, 10)}`;
    if (r.status === 'done') map[key] = { done: true };
    else if (r.snoozed_until) map[key] = { until: r.snoozed_until.slice(0, 10) };
  }
  for (const [key, entry] of Object.entries(pending)) {
    if (entry) map[key] = entry;
    else delete map[key];
  }
  return map;
}

/** First sync: the account's order first, then anyone pinned only on this phone. */
export function mergePins(account: string[], phone: string[]): string[] {
  return [...new Set([...account, ...phone])].slice(0, MAX_PINS);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * One round: send what's waiting, then take the account's version. `read` is
 * called afresh after every await, because the user may tap while it runs.
 */
export async function syncAccount(
  read: () => SyncStore,
  write: (patch: Partial<SyncStore>) => void,
  remote: SyncRemote,
  now: Date = new Date(),
): Promise<void> {
  if (!read().joined) {
    const accountPins = await remote.loadPins();
    const s = read();
    const pins = mergePins(accountPins, s.pins);
    write({
      pins,
      pinsPending: !same(pins, accountPins),
      pendingHandled: { ...s.handled, ...s.pendingHandled },
      joined: true,
    });
  }

  for (const [key, entry] of Object.entries(read().pendingHandled)) {
    if (entry) await remote.saveStatus(toRow(key, entry));
    else {
      const { eventId, occurrence } = splitKey(key);
      await remote.clearStatus(eventId, occurrence);
    }
    // Changed again while sending: leave the newer choice for the next round.
    const pending = { ...read().pendingHandled };
    if (same(pending[key], entry)) {
      delete pending[key];
      write({ pendingHandled: pending });
    }
  }
  const rows = await remote.loadStatuses(toDateOnly(now));
  const handled = mergeStatuses(rows, read().pendingHandled);
  if (!same(handled, read().handled)) write({ handled });

  if (read().pinsPending) {
    const sent = read().pins;
    await remote.savePins(sent);
    if (same(read().pins, sent)) write({ pinsPending: false });
  }
  const pins = await remote.loadPins();
  if (!read().pinsPending && !same(pins, read().pins)) write({ pins });
}
