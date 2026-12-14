import { toDateOnly } from './dates';

/**
 * Turns phone contacts into people Flakey can add, birthday first.
 * Pure (no Expo imports) so it can be unit tested in Node.
 */

export interface ContactDateLike {
  year?: number | null;
  month: number; // 1-12
  day: number; // 1-31
}

/** The subset of an expo-contacts record we read. */
export interface RawContact {
  id: string;
  givenName?: string | null;
  familyName?: string | null;
  fullName?: string | null;
  nickname?: string | null;
  birthday?: ContactDateLike | null;
  dates?: { label?: string | null; date?: ContactDateLike | null }[] | null;
}

export interface ExistingPersonName {
  first_name: string;
  last_name: string | null;
  nickname: string | null;
}

export interface ImportCandidate {
  contactId: string;
  firstName: string;
  lastName: string | null;
  /** yyyy-MM-dd. Unknown years use a placeholder year, like the web wizard. */
  birthday: string;
  yearKnown: boolean;
  daysUntil: number;
}

export interface ImportScan {
  candidates: ImportCandidate[];
  /** Contacts with a birthday who are already in Flakey (matched by name). */
  alreadyAdded: number;
  /** Contacts with no usable birthday. */
  withoutBirthday: number;
}

/** Days from `now` to the next occurrence of a yearly date. */
function daysUntilYearly(month: number, day: number, now: Date): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const next = new Date(today.getFullYear(), month - 1, day);
  if (next < today) next.setFullYear(today.getFullYear() + 1);
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const nameKey = (first: string, last: string | null) => `${first} ${last ?? ''}`.trim().toLocaleLowerCase();

function isLeap(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * The web wizard stores an unknown birth year as the current year. Feb 29 has
 * no such date in most years, so it gets the next leap year instead: still
 * recent enough that the app treats the year as unknown.
 */
function placeholderYear(month: number, day: number, now: Date): number {
  let year = now.getFullYear();
  if (month === 2 && day === 29) while (!isLeap(year)) year++;
  return year;
}

/** Validates a contact date and returns yyyy-MM-dd, or null if it isn't a real date. */
export function contactDateToIso(date: ContactDateLike, now: Date = new Date()): { iso: string; yearKnown: boolean } | null {
  const month = Number(date.month);
  const day = Number(date.day);
  const rawYear = date.year == null ? null : Number(date.year);
  const yearKnown = rawYear != null && Number.isInteger(rawYear) && rawYear >= 1900 && rawYear <= now.getFullYear();
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1) return null;
  const year = yearKnown ? rawYear! : placeholderYear(month, day, now);
  const d = new Date(year, month - 1, day);
  if (d.getMonth() !== month - 1 || d.getDate() !== day) return null; // e.g. 31 April
  return { iso: toDateOnly(d), yearKnown };
}

/** Birthday field first; Android often keeps it in the dates list labelled "birthday". */
function findBirthday(c: RawContact): ContactDateLike | null {
  if (c.birthday?.month && c.birthday?.day) return c.birthday;
  const labelled = c.dates?.find((d) => d.date && /birth/i.test(d.label ?? ''));
  return labelled?.date ?? null;
}

function contactName(c: RawContact): { firstName: string; lastName: string | null } | null {
  const given = clean(c.givenName);
  const family = clean(c.familyName);
  if (given) return { firstName: given, lastName: family || null };
  const nick = clean(c.nickname);
  if (nick) return { firstName: nick, lastName: null };
  const full = clean(c.fullName);
  if (full) return { firstName: full, lastName: null };
  if (family) return { firstName: family, lastName: null };
  return null;
}

export function scanContacts(contacts: RawContact[], existing: ExistingPersonName[], now: Date = new Date()): ImportScan {
  const known = new Set<string>();
  for (const p of existing) {
    known.add(nameKey(clean(p.first_name), clean(p.last_name) || null));
    if (clean(p.nickname)) known.add(nameKey(clean(p.nickname), null));
  }

  const seen = new Set<string>();
  const candidates: ImportCandidate[] = [];
  let alreadyAdded = 0;
  let withoutBirthday = 0;

  for (const c of contacts) {
    const name = contactName(c);
    const raw = findBirthday(c);
    const date = raw ? contactDateToIso(raw, now) : null;
    if (!name || !date) {
      withoutBirthday++;
      continue;
    }
    const key = nameKey(name.firstName, name.lastName);
    if (known.has(key) || known.has(nameKey(name.firstName, null))) {
      alreadyAdded++;
      continue;
    }
    // The same person often appears twice (iCloud + Google); keep one.
    const dupKey = `${key}|${date.iso.slice(5)}`;
    if (seen.has(dupKey)) continue;
    seen.add(dupKey);

    candidates.push({
      contactId: c.id,
      firstName: name.firstName,
      lastName: name.lastName,
      birthday: date.iso,
      yearKnown: date.yearKnown,
      daysUntil: daysUntilYearly(Number(date.iso.slice(5, 7)), Number(date.iso.slice(8, 10)), now),
    });
  }

  candidates.sort((a, b) => a.daysUntil - b.daysUntil || a.firstName.localeCompare(b.firstName));
  return { candidates, alreadyAdded, withoutBirthday };
}
