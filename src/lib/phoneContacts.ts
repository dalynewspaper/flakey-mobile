import { Contact, ContactField, requestPermissionsAsync } from 'expo-contacts';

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
] as const;

/** Asks for contacts access (once), then reads just names and birthdays. Nothing leaves the phone here. */
export async function readContactsWithBirthdays(): Promise<ContactsRead> {
  const permission = await requestPermissionsAsync();
  if (!permission.granted) return { status: 'denied', canAskAgain: permission.canAskAgain };
  const details = await Contact.getAllDetails(FIELDS);
  return {
    status: 'ok',
    limited: permission.accessPrivileges === 'limited',
    contacts: details.map((d) => ({
      id: d.id,
      givenName: d.givenName,
      familyName: d.familyName,
      fullName: d.fullName,
      nickname: d.nickname,
      birthday: d.birthday ?? null,
      dates: d.dates ?? null,
    })),
  };
}
