import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { birthdayFor, EVENT_TYPE_META, upcomingAge } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';
import { joinNames } from '@/lib/sharedDays';
import { Avatar, Button, Card, Em, Text } from '@/ui';

import type { UpcomingEvent } from './data';
import { openComposer } from './messaging';

/**
 * The day itself (or the day before): one big line and a Message button with
 * a drafted note, so acting on a reminder is a single tap.
 */
export function MomentCard({ event }: { event: UpcomingEvent }) {
  const t = useTheme();
  const router = useRouter();
  const name = event.person ? getPersonDisplayName(event.person) : null;
  const isToday = event.daysUntil === 0;
  const birthday = event.event_type === 'birthday' ? birthdayFor(event) : null;
  const turning = birthday ? upcomingAge(birthday) : null;
  const what = event.event_type === 'custom' ? event.title : EVENT_TYPE_META[event.event_type].label.toLowerCase();
  // Christmas, Mother's Day and the like belong to everyone: "It's Christmas.", not "It's Naomi's christmas."
  const holiday = event.event_type !== 'birthday' && event.event_type !== 'anniversary' && event.event_type !== 'custom';
  const holidayName = EVENT_TYPE_META[event.event_type].label;

  const send = () => openComposer(router, { personId: event.person_id, eventId: event.id });

  return (
    <Card tone="ink" style={{ gap: Spacing.md, paddingVertical: Spacing.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md }}>
        <Text variant="eyebrow" style={{ color: t.accent }}>
          {isToday ? 'Today' : 'Tomorrow'}
          {turning ? ` · turns ${turning}` : ''}
        </Text>
        {event.person?.avatar_url ? <Avatar person={event.person} size={48} /> : null}
      </View>
      <Text variant="title" style={{ color: t.onPrimary }}>
        {holiday ? (
          isToday ? (
            <>
              It&apos;s <Em>{holidayName}</Em>.
            </>
          ) : (
            <>
              <Em>{holidayName}</Em> is tomorrow.
            </>
          )
        ) : name ? (
          <>
            {isToday ? "It's " : ''}
            <Em>{name}&apos;s</Em> {what}
            {isToday ? '.' : ' tomorrow.'}
          </>
        ) : (
          <>
            <Em>{event.title}</Em>
            {isToday ? ' is today.' : ' is tomorrow.'}
          </>
        )}
      </Text>
      {name ? (
        <View style={{ gap: Spacing.sm }}>
          <Button title={`Message ${name}`} variant="accent" onPress={send} />
          <Text variant="caption" style={{ color: t.onPrimary, opacity: 0.6 }}>
            A note is drafted for you. Opens WhatsApp, or your share sheet if you don&apos;t use it.
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

/** Christmas and other shared days: said once, with a Message button for each person. */
export function SharedMomentCard({ events }: { events: UpcomingEvent[] }) {
  const t = useTheme();
  const router = useRouter();
  const [first] = events;
  const isToday = first.daysUntil === 0;
  const day = EVENT_TYPE_META[first.event_type].label;
  const withPeople = events.filter((e) => e.person);
  const names = withPeople.map((e) => getPersonDisplayName(e.person));

  return (
    <Card tone="ink" style={{ gap: Spacing.md, paddingVertical: Spacing.xl }}>
      <Text variant="eyebrow" style={{ color: t.accent }}>
        {isToday ? 'Today' : 'Tomorrow'}
      </Text>
      <Text variant="title" style={{ color: t.onPrimary }}>
        {isToday ? (
          <>
            It&apos;s <Em>{day}</Em>.
          </>
        ) : (
          <>
            <Em>{day}</Em> is tomorrow.
          </>
        )}
      </Text>
      {names.length ? (
        <>
          <Text style={{ color: t.onPrimary, opacity: 0.8 }}>{`Say hello to ${joinNames(names)}.`}</Text>
          <View style={{ gap: Spacing.md }}>
            {withPeople.map((e, i) => (
              <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
                <Avatar person={e.person!} size={40} />
                <Text variant="label" numberOfLines={1} style={{ flex: 1, color: t.onPrimary }}>
                  {names[i]}
                </Text>
                <Button
                  title="Message"
                  variant="accent"
                  accessibilityLabel={`Message ${names[i]}`}
                  onPress={() => openComposer(router, { personId: e.person_id, eventId: e.id })}
                  style={{ minHeight: 44, paddingHorizontal: Spacing.lg }}
                />
              </View>
            ))}
          </View>
          <Text variant="caption" style={{ color: t.onPrimary, opacity: 0.6 }}>
            A note is drafted for each. Opens WhatsApp, or your share sheet if you don&apos;t use it.
          </Text>
        </>
      ) : null}
    </Card>
  );
}
