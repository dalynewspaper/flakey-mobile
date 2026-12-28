import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { usePeople, type Person } from '@/features/data';
import { useGroup, useGroupAction, useGroupLinks } from '@/features/groups';
import { formatDayMonth, parseDateOnly } from '@/lib/dates';
import { isListed } from '@/lib/connections';
import { groupError } from '@/lib/groups';
import { haptics } from '@/lib/haptics';
import { getPersonDisplayName, getPersonFullName } from '@/lib/people';
import { Avatar, Button, Card, Divider, Field, Loading, Row, Screen, Text } from '@/ui';

/**
 * Choose one of your people, either to share with the group (someone without
 * Flakey), or, with memberId, to say that a member is someone you already have.
 */
export default function PickPersonScreen() {
  const { groupId, memberId } = useLocalSearchParams<{ groupId: string; memberId?: string }>();
  const router = useRouter();
  const people = usePeople();
  const group = useGroup(groupId);
  const links = useGroupLinks();
  const action = useGroupAction();
  const [query, setQuery] = useState('');

  if (people.isPending || links.isPending || !group.data) return <Loading />;
  const g = group.data;
  const member = g.members.find((m) => m.id === memberId);
  const taken = new Set(g.members.map((m) => links.data?.get(m.id)));
  const q = query.trim().toLowerCase();
  const list = (people.data ?? []).filter(
    (p) =>
      !taken.has(p.id) &&
      (memberId || (isListed(p) && p.birthday)) &&
      `${getPersonFullName(p)} ${p.nickname ?? ''}`.toLowerCase().includes(q),
  );

  const finish = {
    onSuccess: () => {
      haptics.success();
      router.back();
    },
    onError: (e: unknown) => Alert.alert("Couldn't do that", groupError(e)),
  };

  const choose = (p: Person) => {
    const name = getPersonDisplayName(p);
    if (memberId) {
      action.mutate({ type: 'linkMember', memberId, personId: p.id }, finish);
      return;
    }
    Alert.alert(
      `Add ${name} to ${g.name}?`,
      `Everyone in the group will see their name, photo and birthday${g.kind === 'coworkers' ? ', without the year' : ''}. Your notes and their number stay private. Only add someone who would be happy with this, or whose parent or guardian would.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Add', onPress: () => action.mutate({ type: 'addPerson', groupId: g.id, personId: p.id }, finish) },
      ],
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: member ? `Who is ${member.first_name}?` : 'Add someone' }} />
      <Screen>
        <Text muted>
          {member
            ? `Pick the person you already saved, so ${member.first_name} isn't in your list twice. Your own details for them stay as they are.`
            : 'For children, grandparents or anyone without Flakey. Choose someone from your people who has a birthday saved.'}
        </Text>
        <Field value={query} onChangeText={setQuery} placeholder="Search" autoCorrect={false} accessibilityLabel="Search people" />
        {list.length === 0 ? (
          <Text muted>{q ? `No one matches “${query.trim()}”.` : 'No one left to choose from.'}</Text>
        ) : (
          <Card style={{ paddingVertical: Spacing.xs }}>
            {list.map((p, i) => (
              <View key={p.id}>
                {i > 0 ? <Divider /> : null}
                <Row
                  leading={<Avatar person={p} />}
                  title={getPersonFullName(p)}
                  subtitle={p.birthday ? formatDayMonth(parseDateOnly(p.birthday)) : 'No birthday saved'}
                  onPress={action.isPending ? undefined : () => choose(p)}
                />
              </View>
            ))}
          </Card>
        )}
        {!member ? <Button title="Save someone new first" variant="ghost" onPress={() => router.replace('/person/new')} /> : null}
      </Screen>
    </>
  );
}
