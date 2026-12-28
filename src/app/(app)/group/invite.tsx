import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { usePeople, type Person } from '@/features/data';
import { useInviteAction, useSentInvites } from '@/features/group-invites';
import { useGroup, useGroupLinks } from '@/features/groups';
import { sendMessage } from '@/features/messaging';
import { isListed } from '@/lib/connections';
import { groupError, inviteMessage } from '@/lib/groups';
import { getPersonDisplayName, getPersonFullName } from '@/lib/people';
import { formatPhone, whatsappPhone } from '@/lib/phone';
import { Avatar, Card, Divider, Field, Loading, Row, Screen, SectionLabel, Text } from '@/ui';

/** Invite people you've saved: their number holds the invite, and the link goes to their chat. */
export default function InvitePeopleScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const group = useGroup(groupId);
  const people = usePeople();
  const links = useGroupLinks();
  const sent = useSentInvites(groupId);
  const action = useInviteAction(groupId);
  const [query, setQuery] = useState('');

  if (people.isPending || links.isPending || !group.data) return <Loading />;
  const g = group.data;
  const taken = new Set(g.members.map((m) => links.data?.get(m.id)));
  const q = query.trim().toLowerCase();
  const list = (people.data ?? []).filter(
    (p) => isListed(p) && !taken.has(p.id) && `${getPersonFullName(p)} ${p.nickname ?? ''}`.toLowerCase().includes(q),
  );
  const withNumber = list.filter((p) => whatsappPhone(p.phone));
  const without = list.filter((p) => !whatsappPhone(p.phone));

  const send = (p: Person) => sendMessage(inviteMessage(g.name, g.invite_token), p.phone);
  const failed = (e: unknown) => Alert.alert("Couldn't do that", groupError(e));
  const choose = (p: Person) => {
    const inviteId = sent.data?.get(p.id);
    if (!inviteId) {
      action.mutate({ type: 'invite', personId: p.id }, { onSuccess: () => send(p), onError: failed });
      return;
    }
    Alert.alert(`${getPersonDisplayName(p)} is invited`, undefined, [
      { text: 'Send the link again', onPress: () => send(p) },
      { text: 'Cancel invite', style: 'destructive', onPress: () => action.mutate({ type: 'cancel', inviteId }, { onError: failed }) },
      { text: 'Close', style: 'cancel' },
    ]);
  };

  return (
    <Screen>
      <Text muted>
        Choose someone and WhatsApp opens with the link ready to send. If they confirm their number in Flakey, the invite is waiting for
        them there too.
      </Text>
      <Field value={query} onChangeText={setQuery} placeholder="Search" autoCorrect={false} accessibilityLabel="Search people" />
      {list.length === 0 ? <Text muted>{q ? `No one matches “${query.trim()}”.` : 'No one left to invite.'}</Text> : null}
      {withNumber.length > 0 ? (
        <Card style={{ paddingVertical: Spacing.xs }}>
          {withNumber.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Divider /> : null}
              <Row
                leading={<Avatar person={p} />}
                title={getPersonFullName(p)}
                subtitle={formatPhone(p.phone!)}
                trailing={
                  <Text variant="caption" muted>
                    {sent.data?.has(p.id) ? 'Invited' : 'Invite'}
                  </Text>
                }
                onPress={action.isPending ? undefined : () => choose(p)}
              />
            </View>
          ))}
        </Card>
      ) : null}
      {without.length > 0 ? (
        <View style={{ gap: Spacing.sm }}>
          <SectionLabel>Needs a number</SectionLabel>
          <Card style={{ paddingVertical: Spacing.xs }}>
            {without.map((p, i) => (
              <View key={p.id}>
                {i > 0 ? <Divider /> : null}
                <Row
                  leading={<Avatar person={p} />}
                  title={getPersonFullName(p)}
                  subtitle={p.phone ? 'Add the country code' : 'Add their mobile number'}
                  onPress={() => router.push({ pathname: '/person/edit', params: { id: p.id } })}
                />
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}
