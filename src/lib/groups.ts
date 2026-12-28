import { withUnknownYear } from './dates';
import { WEB_APP_URL } from './messages';

/** Groups who share birthdays. The kind is fixed once a group starts: it decides what is shared. */
export type GroupKind = 'family' | 'friends' | 'coworkers';

export const GROUP_KINDS: { value: GroupKind; label: string; example: string }[] = [
  { value: 'family', label: 'Family', example: 'e.g. The Byrnes' },
  { value: 'friends', label: 'Friends', example: 'e.g. College friends' },
  { value: 'coworkers', label: 'Coworkers', example: 'e.g. Dublin office' },
];

export function groupKindLabel(kind: string): string {
  return GROUP_KINDS.find((k) => k.value === kind)?.label ?? 'Group';
}

export function whatGroupSees(kind: string): string {
  return kind === 'coworkers'
    ? 'They see your name, photo and the day and month of your birthday, never the year. Never your notes, phone numbers or other dates.'
    : 'They see your name, photo and birthday. Never your notes, phone numbers or other dates.';
}

export function peopleCount(n: number): string {
  return n === 1 ? '1 person' : `${n} people`;
}

export function inviteLink(token: string): string {
  return `${WEB_APP_URL}/join/${token}`;
}

export function inviteMessage(groupName: string, token: string): string {
  return `Join ${groupName} on Flakey so none of us misses a birthday. Add yours here and we all get a reminder:\n\n${inviteLink(token)}`;
}

/** The invite token in a link, a whole pasted message, or on its own. */
export function inviteTokenFrom(text: string | null | undefined): string | null {
  const value = text?.trim() ?? '';
  const inLink = /(?:flakey\.app|flakey:\/)\/+join\/([0-9a-f]{32})(?![0-9a-f])/i.exec(value);
  if (inLink) return inLink[1].toLowerCase();
  return /^[0-9a-f]{32}$/i.test(value) ? value.toLowerCase() : null;
}

/** The birthday as this kind of group receives it. The server strips the year again. */
export function birthdayToShare(kind: string, birthday: string, yearKnown: boolean): string {
  return kind === 'coworkers' || !yearKnown ? withUnknownYear(birthday) : birthday;
}

const ERRORS: Record<string, string> = {
  invite_not_found: 'This invite no longer works. Ask whoever sent it for a new link.',
  group_full: 'This group is full. Groups can have up to 60 people.',
  too_many_groups: 'You can be in up to 20 groups. Leave one first.',
  too_many_dates: 'This group has reached its limit of 100 dates.',
  invalid_name: 'Add your name.',
  invalid_group_name: 'Give the group a name.',
  invalid_birthday: 'Add a birthday first.',
  invalid_title: 'Give this date a name.',
  invalid_date: 'Pick a date.',
  too_many_invites: 'This group has reached its limit of 60 invites.',
  needs_country_code: 'Add their number with the country code first.',
  already_in_group: 'They are already in this group.',
  not_allowed: "You can't make that change. The group may have changed since you opened it.",
};

/** Plain words for a group_* error. */
export function groupError(error: unknown): string {
  const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
  const code = Object.keys(ERRORS).find((k) => new RegExp(`\\b${k}\\b`).test(message));
  return code ? ERRORS[code] : 'Check your connection and try again.';
}
