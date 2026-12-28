import { useRouter } from 'expo-router';
import { Alert, Switch, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { connectedTo, isListed, ROLE_LABELS } from '@/lib/connections';
import { describeDaysUntil } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';
import { Avatar, Button, Card, Divider, Row, SectionLabel, Text } from '@/ui';

import { sortUpcoming, useConnectionAction, useConnections, useEvents, usePeople, type Person } from './data';

/** Their partner, children and parents among your people, each with their next birthday. */
export function ConnectionsSection({ person, name }: { person: Person; name: string }) {
  const router = useRouter();
  const t = useTheme();
  const people = usePeople();
  const events = useEvents();
  const { links } = useConnections();
  const action = useConnectionAction();

  const connected = connectedTo(person.id, links, people.data ?? []);
  const birthdays = sortUpcoming(events.data).filter((e) => e.event_type === 'birthday');
  const listed = isListed(person);
  // Someone reachable from a parent's or partner's page can live there instead of in People.
  const canHide = connected.some((c) => (c.role === 'parent' || c.role === 'partner') && isListed(c.person));

  return (
    <View style={{ gap: Spacing.sm }}>
      <SectionLabel>Family and partner</SectionLabel>
      {connected.length > 0 ? (
        <Card style={{ paddingVertical: Spacing.xs }}>
          {connected.map(({ link, person: other, role }, i) => {
            const birthday = birthdays.find((e) => e.person_id === other.id);
            return (
              <View key={link.id}>
                {i > 0 ? <Divider /> : null}
                <Row
                  href={{ pathname: '/person/[id]', params: { id: other.id } }}
                  leading={<Avatar person={other} />}
                  title={getPersonDisplayName(other)}
                  subtitle={[ROLE_LABELS[role], birthday ? `Birthday ${describeDaysUntil(birthday.daysUntil).toLowerCase()}` : null]
                    .filter(Boolean)
                    .join(' · ')}
                />
              </View>
            );
          })}
          {canHide || !listed ? (
            <>
              <Divider />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="label">Show {name} in People</Text>
                  <Text variant="caption" muted>
                    {listed ? 'In your People list, and on the pages above.' : 'Only on the pages above. You still get reminders.'}
                  </Text>
                </View>
                <Switch
                  value={listed}
                  disabled={action.isPending}
                  onValueChange={(on) =>
                    action.mutate(
                      { type: 'list', personId: person.id, listed: on },
                      { onError: (e) => Alert.alert("Couldn't change that", e instanceof Error ? e.message : 'Please try again.') },
                    )
                  }
                  trackColor={{ true: t.primary }}
                  thumbColor={listed ? t.onPrimary : undefined}
                  accessibilityLabel={`Show ${name} in People`}
                />
              </View>
            </>
          ) : null}
        </Card>
      ) : null}
      <Button
        title={connected.length > 0 ? 'Add or remove a connection' : '+ Add a child, partner or parent'}
        variant="ghost"
        onPress={() => router.push({ pathname: '/person/connect', params: { id: person.id } })}
      />
    </View>
  );
}
