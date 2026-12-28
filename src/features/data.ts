import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getLocales } from 'expo-localization';
import { useCallback, useEffect, useMemo } from 'react';

import { buildAutoDates } from '@/lib/autoDates';
import { viaFor, type Connection, type Via } from '@/lib/connections';
import { phoneToSave } from '@/lib/phone';
import type { Database } from '@/lib/database.types';
import { getDaysUntil, type DateType, type EventType } from '@/lib/dates';
import { asHolidayCountry, DEFAULT_COUNTRY, type HolidayCountry } from '@/lib/holidays';
import type { RelationshipType } from '@/lib/people';
import { supabase } from '@/lib/supabase';
import { removeAllPhotosOf } from './photos';
import { useAuth } from '@/providers/auth';

type Tables = Database['public']['Tables'];

export type Person = Tables['people']['Row'];
export type FlakeyEvent = Tables['events']['Row'] & {
  person?: {
    id: string;
    first_name: string;
    last_name: string | null;
    nickname: string | null;
    birthday: string | null;
    phone: string | null;
    reminders_muted: boolean;
    relationship_type: RelationshipType;
    avatar_url: string | null;
  } | null;
  /** Whose Mother's Day and Father's Day this date follows. */
  country?: string | null;
  /** "Orla's son", and who to message, for someone connected to one of your people. */
  via?: Via | null;
};
export type Profile = Tables['profiles']['Row'];

const EVENT_SELECT =
  '*, person:people(id, first_name, last_name, nickname, birthday, phone, reminders_muted, relationship_type, avatar_url)';

function useUserId(): string | undefined {
  return useAuth().user?.id;
}

// ---------- People ----------

export function usePeople() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['people', userId],
    enabled: !!userId,
    queryFn: async (): Promise<Person[]> => {
      const { data, error } = await supabase.from('people').select('*').eq('user_id', userId!).order('first_name', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function usePerson(personId: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['person', personId],
    enabled: !!userId && !!personId,
    queryFn: async (): Promise<Person | null> => {
      const { data, error } = await supabase.from('people').select('*').eq('id', personId!).eq('user_id', userId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Child and partner links between your people. Empty while loading, so nothing waits on it. */
export function useConnections() {
  const userId = useUserId();
  const people = usePeople().data;
  const query = useQuery({
    queryKey: ['connections', userId],
    enabled: !!userId,
    queryFn: async (): Promise<Connection[]> => {
      const { data, error } = await supabase.from('person_connections').select('*').eq('user_id', userId!).order('created_at');
      if (error) throw error;
      return data ?? [];
    },
  });
  const links = query.data;
  const via = useMemo(() => {
    const map = new Map<string, Via>();
    for (const p of people ?? []) {
      const v = viaFor(p.id, links ?? [], people ?? []);
      if (v) map.set(p.id, v);
    }
    return map;
  }, [links, people]);
  return { links: links ?? NO_LINKS, via, isPending: query.isPending };
}
const NO_LINKS: Connection[] = [];

/** Connect or disconnect two people, or choose whether someone also shows in the People list. */
export function useConnectionAction() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      a:
        | { type: 'connect'; link: Omit<Tables['person_connections']['Insert'], 'user_id'>; unlist?: string }
        | { type: 'disconnect'; id: string }
        | { type: 'list'; personId: string; listed: boolean },
    ) => {
      if (!userId) throw new Error('Not signed in');
      const setListed = async (id: string, listed: boolean) => {
        const { error } = await supabase.from('people').update({ listed }).eq('id', id).eq('user_id', userId);
        if (error) throw error;
      };
      if (a.type === 'list') return setListed(a.personId, a.listed);
      if (a.type === 'disconnect') {
        const { error } = await supabase.from('person_connections').delete().eq('id', a.id).eq('user_id', userId);
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from('person_connections').insert({ ...a.link, user_id: userId });
      if (error) throw error;
      // Only once they're connected, so nobody can end up in neither place.
      if (a.unlist) await setListed(a.unlist, false);
    },
    onSettled: () => {
      for (const key of ['people', 'person', 'events', 'connections']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

export interface PersonInput {
  firstName: string;
  relationshipType: RelationshipType;
  birthday?: string | null;
  notes?: string | null;
  interests?: string[];
  phone?: string | null;
  /** From a merged phone contact; the app shows first name or nickname. */
  lastName?: string | null;
}

export function useCreatePerson() {
  const userId = useUserId();
  const { country } = useHolidayCountry();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: PersonInput & { avatar?: string | null }): Promise<{ person: Person; addedDates: string[] }> => {
      if (!userId) throw new Error('Not signed in');
      const { data, error } = await supabase
        .from('people')
        .insert({
          user_id: userId,
          first_name: input.firstName.trim(),
          relationship_type: input.relationshipType,
          birthday: input.birthday || null,
          notes: input.notes?.trim() || null,
          interests: input.interests ?? [],
          avatar_url: input.avatar ?? null,
          phone: phoneToSave(input.phone, phoneRegion()),
          last_name: input.lastName?.trim() || null,
        })
        .select()
        .single();
      if (error) throw error;

      // Same as the web wizard: birthday plus role-based key dates, so they
      // appear in Dates and get reminders straight away.
      const autoDates = buildAutoDates({
        firstName: data.first_name,
        relationshipType: data.relationship_type,
        birthday: data.birthday,
        country,
      });
      const addedDates: string[] = [];
      if (autoDates.length > 0) {
        const { error: eventError } = await supabase.from('events').insert(
          autoDates.map((d) => ({
            user_id: userId,
            person_id: data.id,
            title: d.title,
            event_type: d.eventType,
            date_type: 'recurring_annual' as const,
            date_value: d.dateValue,
            importance: d.importance,
            is_active: true,
            is_suggested: false,
          })),
        );
        if (eventError) console.warn('Key dates not created', eventError.message);
        else addedDates.push(...autoDates.map((d) => d.label));
      }
      return { person: data, addedDates };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['people'] });
      qc.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

/**
 * Adds several people at once (from phone contacts), each with a yearly
 * birthday key date so reminders start straight away. Imports land as
 * "friend"; people can change the relationship later.
 */
export function useImportPeople() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      people: { firstName: string; lastName: string | null; birthday: string; phone?: string | null }[],
    ): Promise<number> => {
      if (!userId) throw new Error('Not signed in');
      let added = 0;
      for (let i = 0; i < people.length; i += 100) {
        const chunk = people.slice(i, i + 100);
        const { data, error } = await supabase
          .from('people')
          .insert(
            chunk.map((p) => ({
              user_id: userId,
              first_name: p.firstName,
              last_name: p.lastName,
              birthday: p.birthday,
              relationship_type: 'friend' as const,
              interests: [],
              phone: phoneToSave(p.phone, phoneRegion()),
            })),
          )
          .select('id, first_name, birthday');
        if (error) throw error;
        added += data.length;
        const { error: eventError } = await supabase.from('events').insert(
          data
            .filter((p) => p.birthday)
            .map((p) => ({
              user_id: userId,
              person_id: p.id,
              title: `${p.first_name}'s Birthday`,
              event_type: 'birthday' as const,
              date_type: 'recurring_annual' as const,
              date_value: p.birthday,
              importance: 5,
              is_active: true,
              is_suggested: false,
            })),
        );
        if (eventError) throw eventError;
      }
      return added;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['people'] });
      qc.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useUpdatePerson() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<PersonInput> & { id: string }): Promise<Person> => {
      if (!userId) throw new Error('Not signed in');
      const update: Tables['people']['Update'] = {};
      if (input.firstName !== undefined) update.first_name = input.firstName.trim();
      if (input.relationshipType !== undefined) update.relationship_type = input.relationshipType;
      if (input.birthday !== undefined) update.birthday = input.birthday || null;
      if (input.notes !== undefined) update.notes = input.notes?.trim() || null;
      if (input.interests !== undefined) update.interests = input.interests;
      if (input.phone !== undefined) update.phone = phoneToSave(input.phone, phoneRegion());
      if (input.lastName !== undefined) update.last_name = input.lastName?.trim() || null;
      const { data, error } = await supabase.from('people').update(update).eq('id', id).eq('user_id', userId).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (person) => {
      qc.invalidateQueries({ queryKey: ['people'] });
      qc.invalidateQueries({ queryKey: ['person', person.id] });
      // Dates carry the person's name, number and relationship (which sets the reminder cadence).
      qc.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

/** Turns reminders for one person off or on (phone and, once the server honours it, email too). */
export function useSetRemindersMuted() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, muted }: { id: string; muted: boolean }) => {
      if (!userId) throw new Error('Not signed in');
      const { error } = await supabase.from('people').update({ reminders_muted: muted }).eq('id', id).eq('user_id', userId);
      if (error) throw error;
    },
    onSettled: (_d, _e, { id }) => {
      qc.invalidateQueries({ queryKey: ['person', id] });
      qc.invalidateQueries({ queryKey: ['people'] });
      qc.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useDeletePerson() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (personId: string) => {
      if (!userId) throw new Error('Not signed in');
      // Photo files aren't removed with the row, so clear them first. A failure here shouldn't block the delete.
      const { data: person } = await supabase.from('people').select('id, avatar_url').eq('id', personId).maybeSingle();
      if (person) await removeAllPhotosOf(person).catch(() => undefined);
      const { error } = await supabase.from('people').delete().eq('id', personId).eq('user_id', userId);
      if (error) throw error;
      return personId;
    },
    onSuccess: (personId) => {
      qc.invalidateQueries({ queryKey: ['people'] });
      qc.invalidateQueries({ queryKey: ['connections'] });
      qc.invalidateQueries({ queryKey: ['events'] });
      qc.removeQueries({ queryKey: ['person', personId] });
    },
  });
}

// ---------- Key dates (events) ----------

/** Stamps each date with the country whose Mother's Day and Father's Day apply, and who the person belongs to. */
function useWithContext() {
  const { country } = useHolidayCountry();
  const { via } = useConnections();
  return useCallback(
    (events: FlakeyEvent[]) => events.map((e) => ({ ...e, country, via: (e.person_id && via.get(e.person_id)) || null })),
    [country, via],
  );
}

export function useEvents() {
  const userId = useUserId();
  const withContext = useWithContext();
  return useQuery({
    queryKey: ['events', userId],
    enabled: !!userId,
    select: withContext,
    queryFn: async (): Promise<FlakeyEvent[]> => {
      const { data, error } = await supabase.from('events').select(EVENT_SELECT).eq('user_id', userId!).eq('is_active', true);
      if (error) throw error;
      return (data ?? []) as FlakeyEvent[];
    },
  });
}

export interface UpcomingEvent extends FlakeyEvent {
  daysUntil: number;
}

/** Active dated events sorted by next occurrence, optionally limited to a window. */
export function sortUpcoming(events: FlakeyEvent[] | undefined, daysAhead = Infinity): UpcomingEvent[] {
  return (events ?? [])
    .filter((e) => !!e.date_value)
    .map((e) => ({ ...e, daysUntil: getDaysUntil(e) }))
    .filter((e) => e.daysUntil >= 0 && e.daysUntil <= daysAhead)
    .sort((a, b) => a.daysUntil - b.daysUntil);
}

export function useEvent(eventId: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['events', 'one', eventId],
    enabled: !!userId && !!eventId,
    queryFn: async (): Promise<FlakeyEvent | null> => {
      const { data, error } = await supabase.from('events').select(EVENT_SELECT).eq('id', eventId!).eq('user_id', userId!).maybeSingle();
      if (error) throw error;
      return data as FlakeyEvent | null;
    },
  });
}

export interface EventInput {
  personId: string | null;
  title: string;
  eventType: EventType;
  dateType: DateType;
  dateValue: string;
  importance?: number;
}

export function useSaveEvent() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: EventInput & { id?: string }) => {
      if (!userId) throw new Error('Not signed in');
      const row = {
        person_id: input.personId,
        title: input.title.trim(),
        event_type: input.eventType,
        date_type: input.dateType,
        date_value: input.dateValue,
        importance: input.importance ?? 3,
      };
      const query = id
        ? supabase.from('events').update(row).eq('id', id).eq('user_id', userId)
        : supabase.from('events').insert({ ...row, user_id: userId, is_active: true, is_suggested: false });
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events'] }),
  });
}

export function useDeleteEvent() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (eventId: string) => {
      if (!userId) throw new Error('Not signed in');
      const { error } = await supabase.from('events').delete().eq('id', eventId).eq('user_id', userId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events'] }),
  });
}

// ---------- Profile ----------

export function useProfile() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['profile', userId],
    enabled: !!userId,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** The phone's own region, such as IE. */
export function phoneRegion(): string | null {
  return getLocales()[0]?.regionCode ?? null;
}

/** The phone's own region, when it's one we know the holidays for. */
function phoneCountry(): HolidayCountry | null {
  return asHolidayCountry(phoneRegion());
}

/** Whose Mother's Day and Father's Day to use: your choice in Settings, else the phone's region. */
export function useHolidayCountry() {
  const profile = useProfile();
  return { country: asHolidayCountry(profile.data?.holiday_country) ?? phoneCountry() ?? DEFAULT_COUNTRY };
}

export function useSetHolidayCountry() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (country: HolidayCountry) => {
      if (!userId) throw new Error('Not signed in');
      const { error } = await supabase.from('profiles').update({ holiday_country: country }).eq('id', userId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  });
}

/** Saves the phone's region once, so email reminders use the same days. Never replaces a choice. */
export function useSaveDetectedCountry() {
  const userId = useUserId();
  const qc = useQueryClient();
  const unset = useProfile().data?.holiday_country === null;
  useEffect(() => {
    const country = phoneCountry();
    if (!userId || !unset || !country) return;
    supabase
      .from('profiles')
      .update({ holiday_country: country })
      .eq('id', userId)
      .is('holiday_country', null)
      .then(({ error }) => {
        if (!error) qc.invalidateQueries({ queryKey: ['profile'] });
      });
  }, [userId, unset, qc]);
}

// ---------- Ask-for-birthday links ----------

export type BirthdayRequest = Tables['birthday_requests']['Row'];

/** The user's private share token (same one the web app uses for its links). */
export function useBirthdayRequestToken() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['birthday_request_token', userId],
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.from('profiles').select('birthday_request_token').eq('id', userId!).maybeSingle();
      if (error) throw error;
      return data?.birthday_request_token ?? null;
    },
  });
}

/** Birthdays friends have sent back through a link, waiting to be added. */
export function useBirthdayRequests() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['birthday_requests', userId],
    enabled: !!userId,
    queryFn: async (): Promise<BirthdayRequest[]> => {
      const { data, error } = await supabase
        .from('birthday_requests')
        .select('*')
        .eq('requester_id', userId!)
        .eq('is_processed', false)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/**
 * Adds a returned birthday. If someone by that name is already in the list
 * without a birthday (the usual case: you asked them from their profile),
 * their record is filled in rather than a duplicate created.
 */
export function useApproveBirthdayRequest() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (req: BirthdayRequest): Promise<{ personId: string; merged: boolean }> => {
      if (!userId) throw new Error('Not signed in');
      const { data: people, error: peopleError } = await supabase
        .from('people')
        .select('id, first_name, nickname, birthday')
        .eq('user_id', userId);
      if (peopleError) throw peopleError;
      const match = (people ?? []).find(
        (p) => !p.birthday && (sameName(p.first_name, req.name) || (p.nickname && sameName(p.nickname, req.name))),
      );

      let personId: string;
      let firstName: string;
      if (match) {
        const { error } = await supabase.from('people').update({ birthday: req.birthday }).eq('id', match.id).eq('user_id', userId);
        if (error) throw error;
        personId = match.id;
        firstName = match.first_name;
      } else {
        const { data, error } = await supabase
          .from('people')
          .insert({ user_id: userId, first_name: req.name.trim(), birthday: req.birthday, relationship_type: 'friend', interests: [] })
          .select('id, first_name')
          .single();
        if (error) throw error;
        personId = data.id;
        firstName = data.first_name;
      }

      const { error: eventError } = await supabase.from('events').insert({
        user_id: userId,
        person_id: personId,
        title: `${firstName}'s Birthday`,
        event_type: 'birthday',
        date_type: 'recurring_annual',
        date_value: req.birthday,
        importance: 5,
        is_active: true,
        is_suggested: false,
      });
      if (eventError) throw eventError;

      const { error: doneError } = await supabase.from('birthday_requests').update({ is_processed: true }).eq('id', req.id);
      if (doneError) throw doneError;
      return { personId, merged: !!match };
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['birthday_requests'] });
      qc.invalidateQueries({ queryKey: ['people'] });
      qc.invalidateQueries({ queryKey: ['person'] });
      qc.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useDismissBirthdayRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('birthday_requests').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['birthday_requests'] }),
  });
}

// ---------- Personalised message drafts ----------

/**
 * Up to three short, personal drafts from the `draft-message` backend function,
 * written from the person's notes, relationship and the occasion. Any failure
 * (offline, not deployed, limit reached) resolves to [] so the composer falls
 * back to the simple template: drafting never blocks sending.
 */
export function useMessageDrafts(personId: string | undefined, eventId: string | undefined, toPersonId?: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: ['message-drafts', personId, eventId ?? null, toPersonId ?? null],
    enabled: !!userId && !!personId,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
    queryFn: async (): Promise<string[]> => {
      try {
        const { data, error } = await supabase.functions.invoke('draft-message', {
          body: { person_id: personId, event_id: eventId ?? null, to_person_id: toPersonId ?? null },
        });
        if (error) return [];
        const drafts = (data as { drafts?: unknown } | null)?.drafts;
        return Array.isArray(drafts) ? drafts.filter((d): d is string => typeof d === 'string') : [];
      } catch {
        return [];
      }
    },
  });
}
