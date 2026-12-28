import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Database } from '@/lib/database.types';
import type { DateType, EventType } from '@/lib/dates';
import { birthdayToShare, type GroupKind } from '@/lib/groups';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';

import { removeOldAvatar, uploadMyPhoto } from './photos';

type Tables = Database['public']['Tables'];

export type GroupMember = Tables['group_members']['Row'];
export type GroupDate = Tables['group_dates']['Row'];
export interface Group {
  id: string;
  name: string;
  kind: GroupKind;
  invite_token: string;
  created_at: string;
  members: GroupMember[];
  dates: GroupDate[];
}

/** Your groups, each with its members and shared dates. */
export function useGroups() {
  const userId = useAuth().user?.id;
  return useQuery({
    queryKey: ['groups', userId],
    enabled: !!userId,
    queryFn: async (): Promise<Group[]> => {
      const { data, error } = await supabase
        .from('groups')
        .select('*, members:group_members!group_members_group_id_fkey(*), dates:group_dates!group_dates_group_id_fkey(*)')
        .order('created_at');
      if (error) throw error;
      return data as unknown as Group[];
    },
  });
}

export function useGroup(id: string | undefined) {
  const groups = useGroups();
  return { ...groups, data: groups.data?.find((g) => g.id === id) };
}

/** Which of your people each member is. A member missing here, or null, isn't in your people. */
export function useGroupLinks() {
  const userId = useAuth().user?.id;
  return useQuery({
    queryKey: ['groups', userId, 'links'],
    enabled: !!userId,
    queryFn: async (): Promise<Map<string, string | null>> => {
      const { data, error } = await supabase.from('group_person_links').select('member_id, person_id').eq('user_id', userId!);
      if (error) throw error;
      return new Map(data.map((l) => [l.member_id, l.person_id]));
    },
  });
}

export interface InvitePreview {
  found: boolean;
  name?: string;
  kind?: GroupKind;
  started_by?: string;
  member_count?: number;
  joined_group_id?: string | null;
}

export function useInvitePreview(token: string | null) {
  const userId = useAuth().user?.id;
  return useQuery({
    queryKey: ['groups', userId, 'invite', token],
    enabled: !!token && !!userId,
    queryFn: async (): Promise<InvitePreview> => {
      const { data, error } = await supabase.rpc('group_preview', { _token: token! });
      if (error) throw error;
      return data as unknown as InvitePreview;
    },
  });
}

/** What you share about yourself: a new photo to upload, or one already shared. */
export interface MyDetails {
  firstName: string;
  lastName: string;
  birthday: string;
  yearKnown: boolean;
  photoUrl: string | null;
  newPhoto?: { uri: string; width?: number; height?: number } | null;
}

type Action =
  | { type: 'create'; name: string; kind: GroupKind; me: MyDetails }
  | { type: 'join'; token: string; kind: GroupKind; me: MyDetails }
  | { type: 'updateMe'; groupId: string; kind: GroupKind; me: MyDetails }
  | { type: 'rename'; groupId: string; name: string }
  | { type: 'resetInvite'; groupId: string }
  | { type: 'leave'; groupId: string }
  | { type: 'delete'; groupId: string }
  | { type: 'addPerson'; groupId: string; personId: string }
  | { type: 'removeMember'; memberId: string }
  /** No person: put them back in your people. */
  | { type: 'linkMember'; memberId: string; personId?: string }
  | {
      type: 'saveDate';
      groupId: string;
      dateId?: string;
      memberId: string | null;
      title: string;
      eventType: EventType;
      dateType: DateType;
      dateValue: string;
    }
  | { type: 'deleteDate'; dateId: string };

/** Every change to a group. The server keeps everyone's people and dates in step. */
export function useGroupAction() {
  const userId = useAuth().user?.id;
  const groups = useGroups();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: Action): Promise<string | null> => {
      if (!userId) throw new Error('Not signed in');
      const done = async (call: PromiseLike<{ data: unknown; error: unknown }>) => {
        const { data, error } = await call;
        if (error) throw error;
        return typeof data === 'string' ? data : null;
      };
      const shareMe = async (me: MyDetails, kind: GroupKind, save: (args: MyArgs) => PromiseLike<{ data: unknown; error: unknown }>) => {
        const photo = me.newPhoto ? await uploadMyPhoto(userId, me.newPhoto) : me.photoUrl;
        try {
          return await done(
            save({
              _first_name: me.firstName.trim(),
              _last_name: me.lastName.trim() || undefined,
              _birthday: birthdayToShare(kind, me.birthday, me.yearKnown),
              _photo_url: photo ?? undefined,
            }),
          );
        } catch (e) {
          if (me.newPhoto) await removeOldAvatar(photo).catch(() => undefined);
          throw e;
        }
      };

      switch (a.type) {
        case 'create':
          return shareMe(a.me, a.kind, (me) => supabase.rpc('group_create', { _name: a.name.trim(), _kind: a.kind, ...me }));
        case 'join':
          return shareMe(a.me, a.kind, (me) => supabase.rpc('group_join', { _token: a.token, ...me }));
        case 'updateMe': {
          const mine = (groups.data ?? []).flatMap((g) => g.members.filter((m) => m.user_id === userId));
          const before = mine.find((m) => m.group_id === a.groupId)?.photo_url;
          const result = await shareMe(a.me, a.kind, (me) => supabase.rpc('group_update_me', { _group_id: a.groupId, ...me }));
          // Clear the replaced photo, unless another group still shows it.
          const replaced = before && (a.me.newPhoto || a.me.photoUrl !== before);
          if (replaced && !mine.some((m) => m.group_id !== a.groupId && m.photo_url === before)) {
            await removeOldAvatar(before).catch(() => undefined);
          }
          return result;
        }
        case 'rename':
          return done(supabase.rpc('group_rename', { _group_id: a.groupId, _name: a.name.trim() }));
        case 'resetInvite':
          return done(supabase.rpc('group_reset_invite', { _group_id: a.groupId }));
        case 'leave':
          return done(supabase.rpc('group_leave', { _group_id: a.groupId }));
        case 'delete':
          return done(supabase.rpc('group_delete', { _group_id: a.groupId }));
        case 'addPerson':
          return done(supabase.rpc('group_add_person', { _group_id: a.groupId, _person_id: a.personId }));
        case 'removeMember':
          return done(supabase.rpc('group_remove_member', { _member_id: a.memberId }));
        case 'linkMember':
          return done(supabase.rpc('group_link_member', { _member_id: a.memberId, _person_id: a.personId }));
        case 'saveDate':
          return done(
            supabase.rpc('group_save_date', {
              _group_id: a.groupId,
              _title: a.title.trim(),
              _event_type: a.eventType,
              _date_type: a.dateType,
              _date_value: a.dateValue,
              _member_id: a.memberId ?? undefined,
              _date_id: a.dateId,
            }),
          );
        case 'deleteDate':
          return done(supabase.rpc('group_delete_date', { _date_id: a.dateId }));
      }
    },
    onSettled: () =>
      Promise.all(['groups', 'people', 'person', 'events'].map((key) => qc.invalidateQueries({ queryKey: [key] }))).then(() => undefined),
  });
}

interface MyArgs {
  _first_name: string;
  _last_name?: string;
  _birthday: string;
  _photo_url?: string;
}
