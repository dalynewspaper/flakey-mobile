import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Alert, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { peopleCount } from '@/lib/groups';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { Button, Card, Text } from '@/ui';

/** Groups someone added your confirmed number to. Nothing is shared until you join. */
export function useMyInvites() {
  const userId = useAuth().user?.id;
  return useQuery({
    queryKey: ['my-invites', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('group_my_invites');
      if (error) throw error;
      return data;
    },
  });
}

/** Your people you've already invited to this group. */
export function useSentInvites(groupId: string) {
  const userId = useAuth().user?.id;
  return useQuery({
    queryKey: ['sent-invites', userId, groupId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('group_invites').select('id, person_id').eq('group_id', groupId);
      if (error) throw error;
      return new Map(data.map((i) => [i.person_id, i.id]));
    },
  });
}

export function useInviteAction(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: { type: 'invite'; personId: string } | { type: 'cancel'; inviteId: string }) => {
      const { error } =
        a.type === 'invite'
          ? await supabase.rpc('group_invite_person', { _group_id: groupId, _person_id: a.personId })
          : await supabase.rpc('group_cancel_invite', { _invite_id: a.inviteId });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['sent-invites'] }),
  });
}

/** "Brian added you to The Byrnes. Join?" Renders nothing when there are none. */
export function GroupInvites() {
  const router = useRouter();
  const invites = useMyInvites();
  const qc = useQueryClient();
  const decline = useMutation({
    mutationFn: async (groupId: string) => {
      const { error } = await supabase.rpc('group_decline_invite', { _group_id: groupId });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['my-invites'] }),
  });
  if (!invites.data?.length) return null;

  const confirmDecline = (groupId: string, name: string) =>
    Alert.alert(`Say no to ${name}?`, "They won't be told, and you won't be asked again. You can still join later with a link.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'No thanks',
        style: 'destructive',
        onPress: () => decline.mutate(groupId, { onError: () => Alert.alert("Couldn't do that", 'Check your connection and try again.') }),
      },
    ]);

  return (
    <>
      {invites.data.map((i) => (
        <Card key={i.group_id} style={{ gap: Spacing.md }}>
          <View style={{ gap: Spacing.xs }}>
            <Text variant="heading">
              {i.invited_by} invited you to {i.name}
            </Text>
            <Text muted>
              {peopleCount(i.member_count)} so far. Join to share your birthday and get reminders for theirs. Nothing is shared until you
              do.
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            <Button
              title="See invite"
              onPress={() => router.push({ pathname: '/join/[token]', params: { token: i.invite_token } })}
              style={{ flex: 1 }}
            />
            <Button title="No thanks" variant="ghost" onPress={() => confirmDecline(i.group_id, i.name)} disabled={decline.isPending} />
          </View>
        </Card>
      ))}
    </>
  );
}
