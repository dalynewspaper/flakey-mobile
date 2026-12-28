import type { Database } from './database.types';
import { getPersonDisplayName, type PersonNameFields } from './people';
import { joinNames } from './sharedDays';

/**
 * Who belongs to whom among your people: child or partner, one level deep.
 * A link says "person_id is the child (or partner) of related_person_id".
 * Pure, so it can be tested. Links are private to you.
 */

export type Connection = Database['public']['Tables']['person_connections']['Row'];
export type ConnectionRole = 'child' | 'son' | 'daughter' | 'partner' | 'parent';

export interface ConnectedPerson extends PersonNameFields {
  id: string;
  phone: string | null;
  /** false: kept on the page of whoever they're connected to, not in the People list. */
  listed: boolean;
}

/** How someone is introduced ("Orla's son"), and who to message instead when they have no number. */
export interface Via {
  label: string;
  contact: { id: string; name: string; phone: string | null } | null;
}

export const ROLE_LABELS: Record<ConnectionRole, string> = {
  child: 'Child',
  son: 'Son',
  daughter: 'Daughter',
  partner: 'Partner',
  parent: 'Parent',
};

export const isListed = (p: { listed?: boolean | null }) => p.listed !== false;

/** What the other person in this link is to `personId`: "child" on a parent's page, "parent" on a child's. */
export function roleOf(link: Connection, personId: string): ConnectionRole {
  if (link.kind === 'partner') return 'partner';
  if (link.person_id === personId) return 'parent';
  return link.label ?? 'child';
}

/** Everyone connected to this person: partner first, then children, then parents. */
export function connectedTo<P extends { id: string }>(personId: string, links: Connection[], people: P[]) {
  const order = (r: ConnectionRole) => (r === 'partner' ? 0 : r === 'parent' ? 2 : 1);
  return links
    .filter((l) => l.person_id === personId || l.related_person_id === personId)
    .flatMap((link) => {
      const otherId = link.person_id === personId ? link.related_person_id : link.person_id;
      const person = people.find((p) => p.id === otherId);
      return person ? [{ link, person, role: roleOf(link, personId) }] : [];
    })
    .sort((a, b) => order(a.role) - order(b.role));
}

/** The row to save when `other` is the `role` of `person`. */
export function linkFor(personId: string, otherId: string, role: ConnectionRole, childLabel: 'son' | 'daughter' | null = null) {
  if (role === 'parent') return { person_id: personId, related_person_id: otherId, kind: 'child' as const, label: childLabel };
  return {
    person_id: otherId,
    related_person_id: personId,
    kind: role === 'partner' ? ('partner' as const) : ('child' as const),
    label: role === 'son' || role === 'daughter' ? role : null,
  };
}

/**
 * A child is introduced through their parents. A partner only when they aren't
 * in your People list: two people you know well don't need introducing.
 */
export function viaFor(personId: string, links: Connection[], people: ConnectedPerson[]): Via | null {
  const me = people.find((p) => p.id === personId);
  if (!me) return null;
  const all = connectedTo(personId, links, people);
  const parents = all.filter((c) => c.role === 'parent');
  const partners = all.filter((c) => c.role === 'partner');
  const children = all.filter((c) => c.role !== 'parent' && c.role !== 'partner');
  const through = parents.length ? parents : isListed(me) ? [] : partners.length ? partners : children;
  if (through.length === 0) return null;

  const word = parents.length ? (parents.find((c) => c.link.label)?.link.label ?? 'child') : partners.length ? 'partner' : 'parent';
  const label = `${joinNames(through.map((c) => getPersonDisplayName(c.person)))}'s ${word}`;
  // Their own number wins, and nobody is messaged through their child.
  const reach = me.phone || word === 'parent' ? undefined : (through.find((c) => c.person.phone) ?? through[0]).person;
  return { label, contact: reach ? { id: reach.id, name: getPersonDisplayName(reach), phone: reach.phone } : null };
}
