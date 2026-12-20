import { Contact, ContactField, getPermissionsAsync, requestPermissionsAsync } from 'expo-contacts';

import type { RawContact } from './contactImport';

export type ContactsRead =
  | { status: 'ok'; contacts: RawContact[]; limited: boolean }
  | { status: 'denied'; canAskAgain: boolean }
  | { status: 'unavailable' };

const FIELDS = [
  ContactField.GIVEN_NAME,
  ContactField.FAMILY_NAME,
  ContactField.FULL_NAME,
  ContactField.NICKNAME,
  ContactField.BIRTHDAY,
  ContactField.DATES,
  ContactField.PHONES,
] as const;

/** Asks for contacts access (once), then reads names, birthdays and phone numbers. Nothing leaves the phone here. */
export async function readContactsWithBirthdays(): Promise<ContactsRead> {
  const permission = await requestPermissionsAsync();
  if (!permission.granted) return { status: 'denied', canAskAgain: permission.canAskAgain };
  const details = await Contact.getAllDetails(FIELDS);
  return {
    status: 'ok',
    limited: permission.accessPrivileges === 'limited',
    contacts: details.map(toRaw),
  };
}

type Details = Awaited<ReturnType<typeof Contact.getAllDetails<typeof FIELDS>>>[number];

function toRaw(d: Details): RawContact {
  return {
    id: d.id,
    givenName: d.givenName,
    familyName: d.familyName,
    fullName: d.fullName,
    nickname: d.nickname,
    birthday: d.birthday ?? null,
    dates: d.dates ?? null,
    phones: d.phones ?? null,
  };
}

/**
 * Opens the phone's own contact picker (no list access needed to pick). Reading
 * the chosen contact's details may need permission, which is asked only then.
 */
export async function pickContact(): Promise<RawContact | null> {
  const contact = await Contact.presentPicker();
  if (!contact) return null;
  try {
    return toRaw({ ...(await contact.getDetails(FIELDS)), id: contact.id } as Details);
  } catch {
    const permission = await requestPermissionsAsync();
    if (!permission.granted) return null;
    return toRaw({ ...(await contact.getDetails(FIELDS)), id: contact.id } as Details);
  }
}

/** Contacts whose name starts like `name`, only if contacts access was already given. Never prompts. */
export async function contactsNamed(name: string): Promise<RawContact[]> {
  if (name.trim().length < 2) return [];
  const permission = await getPermissionsAsync();
  if (!permission.granted) return [];
  const details = await Contact.getAllDetails(FIELDS, { name: name.trim(), limit: 10 });
  return details.map(toRaw);
}
