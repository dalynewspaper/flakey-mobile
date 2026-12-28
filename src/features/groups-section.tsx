import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { groupKindLabel, peopleCount } from '@/lib/groups';
import { Avatar, Button, Card, Divider, Row, SectionLabel, Text } from '@/ui';

import { useGroups } from './groups';
import { useMyPhone, usePhoneLinkReady } from './phone-link';

/** Your groups at the top of People, or an invitation to start one. */
export function GroupsSection() {
  const router = useRouter();
  const groups = useGroups();
  const phone = useMyPhone();
  const canConfirm = usePhoneLinkReady() && phone.isSuccess && !phone.data;
  // Groups are extra: a failed load shouldn't get in the way of your people.
  if (!groups.data) return null;

  const buttons = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
      <Button title="Start a group" variant="secondary" onPress={() => router.push('/group/edit')} style={{ flexGrow: 1 }} />
      <Button title="Join with a link" variant="ghost" onPress={() => router.push('/join')} />
    </View>
  );

  return (
    <View style={{ gap: Spacing.sm }}>
      <SectionLabel>Groups</SectionLabel>
      {groups.data.length === 0 ? (
        <Card style={{ gap: Spacing.md }}>
          <Text variant="heading">Remember birthdays together</Text>
          <Text muted>
            Start a group for family, friends or coworkers. Everyone adds their own birthday, and everyone gets the reminders.
          </Text>
          {buttons}
        </Card>
      ) : (
        <>
          <Card style={{ paddingVertical: Spacing.xs }}>
            {groups.data.map((g, i) => (
              <View key={g.id}>
                {i > 0 ? <Divider /> : null}
                <Row
                  onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id } })}
                  leading={<Avatar person={{ first_name: g.name }} />}
                  title={g.name}
                  subtitle={`${groupKindLabel(g.kind)} · ${peopleCount(g.members.length)}`}
                />
              </View>
            ))}
          </Card>
          {buttons}
          {canConfirm ? (
            <Button title="Confirm your number, so people can add you" variant="ghost" onPress={() => router.push('/phone')} />
          ) : null}
        </>
      )}
    </View>
  );
}
