import type { RawContact } from './contactImport';

export type ContactsRead =
  | { status: 'ok'; contacts: RawContact[]; limited: boolean }
  | { status: 'denied'; canAskAgain: boolean }
  | { status: 'unavailable' };

/** Browsers have no address book to read. */
export async function readContactsWithBirthdays(): Promise<ContactsRead> {
  return { status: 'unavailable' };
}

export async function pickContact(): Promise<RawContact | null> {
  return null;
}

export async function contactsNamed(_name: string): Promise<RawContact[]> {
  return [];
}

export async function pickContactPhoto(): Promise<null> {
  return null;
}
