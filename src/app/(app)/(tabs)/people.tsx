import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { BirthdayRequestsCard } from '@/features/birthday-requests';
import { usePersonQuickActions } from '@/features/quick-actions';
import { GroupInvites, useMyInvites } from '@/features/group-invites';
import { GroupsSection } from '@/features/groups-section';
import { useGroups } from '@/features/groups';
import { sortUpcoming, useConnections, useEvents, usePeople } from '@/features/data';
import { isListed } from '@/lib/connections';
import { describeDaysUntil } from '@/lib/dates';
import { getPersonDisplayName, getPersonFullName, relationshipLabel } from '@/lib/people';
import { AddButton, Avatar, Button, Card, Divider, EmptyState, ErrorNotice, Field, Loading, Row, Text } from '@/ui';
import { SwipeRow } from '@/ui/swipe-row';
import { TabScreen } from '@/ui/tab-screen';

export default function PeopleScreen() {
  const router = useRouter();
  const people = usePeople();
  const events = useEvents();
  const { via } = useConnections();
  const groups = useGroups();
  const invites = useMyInvites();
  const [query, setQuery] = useState('');
  // Opened from the app icon's Search people: start with the keyboard up.
  const { search } = useLocalSearchParams<{ search?: string }>();
  const quick = usePersonQuickActions();

  // Soonest upcoming date per person, for the row subtitle.
  const nextByPerson = useMemo(() => {
    const map = new Map<string, { title: string; days: number }>();
    for (const e of sortUpcoming(events.data)) {
      if (e.person_id && !map.has(e.person_id)) map.set(e.person_id, { title: e.title, days: e.daysUntil });
    }
    return map;
  }, [events.data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = people.data ?? [];
    // People kept on someone else's page stay out of the list, but search finds them.
    if (!q) return list.filter(isListed);
    return list.filter((p) => `${getPersonFullName(p)} ${p.nickname ?? ''}`.toLowerCase().includes(q));
  }, [people.data, query]);

  if (people.isPending) return <Loading />;

  return (
    <TabScreen
      eyebrow={people.data ? `${people.data.filter(isListed).length} in your circle` : undefined}
      title="People"
      action={<AddButton label="Add someone" onPress={() => router.push('/person/new')} />}
      refreshing={people.isRefetching}
      onRefresh={() => {
        people.refetch();
        events.refetch();
        groups.refetch();
        invites.refetch();
      }}>
      <BirthdayRequestsCard />
      <GroupInvites />
      <GroupsSection />
      {people.isError ? (
        <ErrorNotice error={people.error} onRetry={() => people.refetch()} />
      ) : (people.data?.length ?? 0) === 0 ? (
        <EmptyState
          title="Start your garden"
          body="Add the people you don't want to drift from. The quickest start: bring in the birthdays already saved in your contacts."
          action={
            <View style={{ gap: Spacing.sm, alignSelf: 'stretch' }}>
              <Button title="Import birthdays from contacts" onPress={() => router.push('/import-contacts')} />
              <Button title="Add someone" variant="secondary" onPress={() => router.push('/person/new')} />
            </View>
          }
        />
      ) : (
        <>
          <Field
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            autoFocus={search === '1'}
            returnKeyType="search"
            enablesReturnKeyAutomatically
            onSubmitEditing={() => {
              // Return opens the only match, like Spotlight.
              if (filtered.length === 1) router.push({ pathname: '/person/[id]', params: { id: filtered[0].id } });
            }}
            accessibilityLabel="Search people"
          />
          <Button title="Import birthdays from contacts" variant="secondary" onPress={() => router.push('/import-contacts')} />
          {filtered.length === 0 ? (
            <Text muted>No one matches “{query.trim()}”.</Text>
          ) : (
            <Card style={{ paddingVertical: Spacing.xs }}>
              {filtered.map((p, i) => {
                const next = nextByPerson.get(p.id);
                const actions = quick(p);
                const subtitle = [
                  isListed(p) ? relationshipLabel(p.relationship_type) : via.get(p.id)?.label,
                  next ? `${next.title} ${describeDaysUntil(next.days).toLowerCase()}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <View key={p.id}>
                    {i > 0 ? <Divider /> : null}
                    <SwipeRow start={actions.start} end={actions.end}>
                      <Row
                        href={{ pathname: '/person/[id]', params: { id: p.id } }}
                        menu={actions.menu}
                        zoomLeading
                        leading={<Avatar person={p} />}
                        title={getPersonDisplayName(p)}
                        subtitle={subtitle}
                      />
                    </SwipeRow>
                  </View>
                );
              })}
            </Card>
          )}
        </>
      )}
    </TabScreen>
  );
}
