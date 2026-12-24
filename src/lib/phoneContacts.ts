import { Contact, ContactField, getPermissionsAsync, requestPermissionsAsync } from 'expo-contacts';

import { presentContactPickerAsync } from 'expo-contacts/legacy';

import { pickedContactToRaw, type RawContact } from './contactImport';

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
 * Opens the phone's own contact picker. The picker hands back the chosen
 * contact's details itself, so no contacts permission is needed, and it works
 * with limited access or contacts the app can't otherwise see. (Looking the
 * contact up again by id failed in exactly those cases.)
 */
export async function pickContact(): Promise<RawContact | null> {
  let picked;
  try {
    picked = await presentContactPickerAsync();
  } catch (e) {
    // Android reads the chosen contact back through the address book, which needs permission.
    const permission = await requestPermissionsAsync();
    if (!permission.granted) throw e;
    picked = await presentContactPickerAsync();
  }
  return picked ? pickedContactToRaw(picked) : null;
}

/** Contacts whose name starts like `name`, only if contacts access was already given. Never prompts. */
export async function contactsNamed(name: string): Promise<RawContact[]> {
  if (name.trim().length < 2) return [];
  const permission = await getPermissionsAsync();
  if (!permission.granted) return [];
  const details = await Contact.getAllDetails(FIELDS, { name: name.trim(), limit: 10 });
  return details.map(toRaw);
}

/** Opens the contact picker and returns the chosen contact's photo, if they have one. */
export async function pickContactPhoto(): Promise<{ uri: string; width?: number; height?: number } | null | 'none'> {
  const picked = await presentContactPickerAsync();
  if (!picked) return null;
  const image = picked.rawImage?.uri ? picked.rawImage : picked.image;
  if (!image?.uri) return 'none';
  return { uri: image.uri, width: image.width, height: image.height };
}
