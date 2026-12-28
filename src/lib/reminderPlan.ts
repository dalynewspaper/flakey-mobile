import {
  EVENT_TYPE_META,
  getNextOccurrence,
  isBirthYearUnknown,
  occurrenceInYear,
  parseDateOnly,
  type DateType,
  type EventType,
} from './dates';
import type { RelationshipType } from './people';
import { handledKey, type HandledMap } from './handled';
import { isSharedDay, joinNames } from './sharedDays';

/**
 * Pure planning for on-device reminders (no Expo imports, so it can be unit
 * tested in Node). Scheduling lives in localReminders.ts.
 */

/**
 * Cadence: the inner circle get time to plan; everyone else a heads-up the day
 * before and on the day. Fewer, better-timed notifications keep people from
 * muting Flakey altogether.
 */
export type ReminderTier = 'close' | 'standard';
export const CLOSE_RELATIONSHIPS: RelationshipType[] = ['partner', 'parent', 'sibling', 'child'];
export const TIER_OFFSETS: Record<ReminderTier, readonly number[]> = {
  close: [30, 10, 3, 1, 0],
  standard: [1, 0],
};
/** Every offset in use (the server's email job still sends all of these). */
export const REMINDER_OFFSETS = TIER_OFFSETS.close;
export const REMINDER_HOUR = 9; // 9am local time
export const DIGEST_WEEKDAY = 0; // Sunday
export const DIGEST_HOUR = 18; // 6pm local time
export const DIGEST_WEEKS = 4;
export const MAX_SCHEDULED = 60; // iOS allows 64 pending; leaves room for the digests
export const ID_PREFIX = 'flakey-reminder:';

export function tierFor(relationship: RelationshipType | null | undefined): ReminderTier {
  return relationship && CLOSE_RELATIONSHIPS.includes(relationship) ? 'close' : 'standard';
}

/** Plain-English cadence, for settings and a person's page. */
export function describeCadence(tier: ReminderTier): string {
  return tier === 'close' ? '30, 10, 3 and 1 days before each date, and on the day' : 'The day before each date, and on the day';
}

export interface ReminderEvent {
  id: string;
  title: string;
  date_value: string | null;
  date_type: DateType;
  event_type?: EventType;
  personName: string | null;
  personId?: string | null;
  personPhone?: string | null;
  /** Who they are to you; decides how many reminders a date gets. No person = standard. */
  relationship?: RelationshipType | null;
  /** "Orla's son", for someone connected to one of your people, and who to message about them. */
  via?: { label: string; contact: { name: string } | null } | null;
  /** For the age they turn, when the year is known. */
  birthday?: string | null;
  /** Whose Mother's Day and Father's Day to use. */
  country?: string | null;
  /** Done or snoozed occurrences, from swiping on Today. */
  handled?: HandledMap;
}

export interface PlannedReminder {
  id: string;
  eventId: string;
  fireAt: Date;
  daysBefore: number;
  title: string;
  body: string;
  /** Carried in the notification: tapping opens this person, Message drafts a note. */
  personId: string | null;
  personName: string | null;
  personPhone: string | null;
  eventType: EventType;
  eventTitle: string;
  /** One reminder for several people's Christmas: tapping opens Today, which lists them. */
  shared: boolean;
}

/** Mirrors composeReminderTitle in the server's send-event-reminders. */
export function reminderTitle(daysBefore: number, eventTitle: string, personName: string | null, eventType: EventType = 'custom'): string {
  const forWhom = personName && !eventTitle.includes(personName) ? ` for ${personName}` : '';
  // The day's own emoji (🎄 Christmas, 🎂 birthday); 🎉 for anything custom.
  const emoji = eventType === 'custom' ? '🎉' : EVENT_TYPE_META[eventType].emoji;
  if (daysBefore === 0) return `${emoji} Today: ${eventTitle}${forWhom}`;
  if (daysBefore === 1) return `⏰ Tomorrow: ${eventTitle}${forWhom}`;
  return `${eventTitle}${forWhom} is in ${daysBefore} days`;
}

/** "Orla's son Finn turns 9 tomorrow": says who they are, for people you know through someone else. */
export function connectedBirthdayTitle(daysBefore: number, who: string, turning: number | null): string {
  const when = daysBefore === 0 ? 'today' : daysBefore === 1 ? 'tomorrow' : `in ${daysBefore} days`;
  const emoji = daysBefore === 0 ? '🎂 ' : daysBefore === 1 ? '⏰ ' : '';
  return `${emoji}${turning ? `${who} turns ${turning} ${when}` : `${who} has a birthday ${when}`}`;
}

function reminderBody(daysBefore: number, personName: string | null): string {
  const who = personName ?? 'them';
  if (daysBefore === 0) return `A quick message to ${who} goes a long way.`;
  if (daysBefore <= 3) return `Still time for something thoughtful for ${who}.`;
  return `Plenty of time to plan something for ${who}.`;
}

function ageOn(day: Date, birthday: string | null | undefined): number | null {
  if (!birthday || isBirthYearUnknown(birthday)) return null;
  const age = day.getFullYear() - parseDateOnly(birthday).getFullYear();
  return age > 0 ? age : null;
}

/** Pure planner: every future reminder for the given events, soonest first, capped. */
export function planReminders(events: ReminderEvent[], now: Date = new Date(), limit = MAX_SCHEDULED): PlannedReminder[] {
  const planned: PlannedReminder[] = [];
  for (const e of events) {
    if (!e.date_value) continue;
    const first = getNextOccurrence(e, now);
    // For yearly dates also plan the following year, so "30 days before"
    // reminders for an occurrence just after today's are still covered.
    const occurrences = e.date_type === 'recurring_annual' ? [first, occurrenceInYear(e, first.getFullYear() + 1)] : [first];
    for (const occurrence of occurrences) {
      const handled = e.handled?.[handledKey(e.id, occurrence)];
      if (handled?.done) continue;
      const offsets = [...TIER_OFFSETS[tierFor(e.relationship)]];
      // Snoozed: nothing before the snooze day, and one reminder on it.
      const until = handled?.until ? parseDateOnly(handled.until) : null;
      if (until) {
        const daysBefore = Math.round((occurrence.getTime() - until.getTime()) / 86_400_000);
        if (daysBefore >= 0 && !offsets.includes(daysBefore)) offsets.push(daysBefore);
      }
      for (const daysBefore of offsets) {
        const fireAt = new Date(occurrence.getFullYear(), occurrence.getMonth(), occurrence.getDate() - daysBefore, REMINDER_HOUR, 0, 0);
        if (fireAt <= now) continue;
        if (until && fireAt < until) continue;
        planned.push({
          id: `${ID_PREFIX}${e.id}:${occurrence.getFullYear()}:${daysBefore}`,
          eventId: e.id,
          fireAt,
          daysBefore,
          title:
            e.via && e.personName && e.event_type === 'birthday'
              ? connectedBirthdayTitle(daysBefore, `${e.via.label} ${e.personName}`, ageOn(occurrence, e.birthday))
              : reminderTitle(daysBefore, e.title, e.personName, e.event_type ?? 'custom'),
          body: reminderBody(daysBefore, daysBefore === 0 && e.via?.contact ? e.via.contact.name : e.personName),
          personId: e.personId ?? null,
          personName: e.personName,
          personPhone: e.personPhone ?? null,
          eventType: e.event_type ?? 'custom',
          eventTitle: e.title,
          shared: false,
        });
      }
    }
  }
  // Merge before the cap, so shared days also leave room for more reminders.
  return mergeSharedDays(planned)
    .sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime())
    .slice(0, limit);
}

/** Several people's Christmas at the same moment becomes one reminder naming them all. */
function mergeSharedDays(planned: PlannedReminder[]): PlannedReminder[] {
  const merged: PlannedReminder[] = [];
  const groups = new Map<string, PlannedReminder[]>();
  for (const p of planned) {
    if (!isSharedDay(p.eventType)) {
      merged.push(p);
      continue;
    }
    const key = `${p.eventType}:${p.fireAt.getTime()}:${p.daysBefore}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  for (const group of groups.values()) {
    const [first] = group;
    if (group.length === 1) {
      merged.push(first);
      continue;
    }
    const label = EVENT_TYPE_META[first.eventType].label;
    const names = [...new Set(group.flatMap((p) => (p.personName ? [p.personName] : [])))];
    const who = names.length ? joinNames(names) : null;
    merged.push({
      ...first,
      id: `${ID_PREFIX}shared:${first.eventType}:${toKey(first.fireAt)}:${first.daysBefore}`,
      title: reminderTitle(first.daysBefore, label, null, first.eventType),
      body: first.daysBefore === 0 && who ? `Say hello to ${who}.` : reminderBody(first.daysBefore, who),
      personId: null,
      personName: null,
      personPhone: null,
      eventTitle: label,
      shared: true,
    });
  }
  return merged;
}

/** "Remind me later" from a notification: 7pm today, or two hours from now if it's already evening. */
export function laterTime(now: Date = new Date()): Date {
  const evening = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 19, 0, 0);
  return now.getTime() < evening.getTime() - 30 * 60_000 ? evening : new Date(now.getTime() + 2 * 3_600_000);
}

export interface PlannedDigest {
  id: string;
  fireAt: Date;
  title: string;
  body: string;
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Sunday-evening summaries of the week ahead (Monday to Sunday), for the next
 * few weeks. Weeks with nothing on are skipped, so the digest never nags.
 */
export function planWeeklyDigests(events: ReminderEvent[], now: Date = new Date(), weeks = DIGEST_WEEKS): PlannedDigest[] {
  const digests: PlannedDigest[] = [];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const firstSunday = new Date(today);
  firstSunday.setDate(today.getDate() + ((DIGEST_WEEKDAY - today.getDay() + 7) % 7));

  for (let w = 0; w < weeks + 1 && digests.length < weeks; w++) {
    const sunday = new Date(firstSunday.getFullYear(), firstSunday.getMonth(), firstSunday.getDate() + 7 * w);
    const fireAt = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate(), DIGEST_HOUR, 0, 0);
    if (fireAt <= now) continue;
    const start = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 1);
    const end = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 8);

    const inWeek = events
      .filter((e) => e.date_value)
      .map((e) => ({ e, when: getNextOccurrence(e, start) }))
      .filter(({ when }) => when >= start && when < end)
      .sort((a, b) => a.when.getTime() - b.when.getTime());
    if (inWeek.length === 0) continue;

    // Five people's Christmas is one date in the week, called Christmas.
    const labels = new Map<string, string>();
    for (const { e, when } of inWeek) {
      const day = WEEKDAY[when.getDay()];
      const type = e.event_type ?? 'custom';
      if (isSharedDay(type)) labels.set(`${type}:${toKey(when)}`, `${EVENT_TYPE_META[type].label} (${day})`);
      else labels.set(e.id, `${e.personName ?? e.title} (${day})`);
    }
    const all = [...labels.values()];
    const shown = all.slice(0, 3);
    const more = all.length - shown.length;
    const list = shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(', ')}${more > 0 ? ', ' : ' and '}${shown[shown.length - 1]}`;
    digests.push({
      id: `${ID_PREFIX}digest:${toKey(sunday)}`,
      fireAt,
      title: all.length === 1 ? 'One date this week' : `${all.length} dates this week`,
      body: more > 0 ? `${list} and ${more} more.` : `${list}.`,
    });
  }
  return digests;
}

function toKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
