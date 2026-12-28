import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Colors, Spacing, type Palette } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { birthdayFor, EVENT_TYPE_META, upcomingAge } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';
import { joinNames } from '@/lib/sharedDays';
import { Avatar, Button, Card, Em, Text } from '@/ui';

import type { UpcomingEvent } from './data';
import { openComposer } from './messaging';

/** Lime on the black card; in dark mode the card is white, where lime can't be read. */
const eyebrowColor = (t: Palette) => (t.onPrimary === Colors.light.onPrimary ? t.accent : t.onPrimary);

/** "Turns 60" for a birthday with a known year. */
export function turningLabel(event: UpcomingEvent): string | null {
  const birthday = event.event_type === 'birthday' ? birthdayFor(event) : null;
  const age = birthday ? upcomingAge(birthday) : null;
  return age ? `Turns ${age}` : null;
}

/**
 * The day itself (or the day before): one big line and a Message button with
 * a drafted note, so acting on a reminder is a single tap.
 */
export function MomentCard({ event }: { event: UpcomingEvent }) {
  const t = useTheme();
  const router = useRouter();
  const name = event.person ? getPersonDisplayName(event.person) : null;
  const contact = event.via?.contact?.name ?? name;
  const isToday = event.daysUntil === 0;
  const birthday = event.event_type === 'birthday' ? birthdayFor(event) : null;
  const turning = birthday ? upcomingAge(birthday) : null;
  const what = event.event_type === 'custom' ? event.title : EVENT_TYPE_META[event.event_type].label.toLowerCase();
  // Christmas, Mother's Day and the like belong to everyone: "It's Christmas.", not "It's Orla's christmas."
  const holiday = event.event_type !== 'birthday' && event.event_type !== 'anniversary' && event.event_type !== 'custom';
  const holidayName = EVENT_TYPE_META[event.event_type].label;

  const send = () => openComposer(router, { personId: event.person_id, eventId: event.id });

  return (
    <Card tone="ink" style={{ gap: Spacing.md, paddingVertical: Spacing.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md }}>
        <Text variant="eyebrow" style={{ color: eyebrowColor(t), flex: 1 }}>
          {isToday ? 'Today' : 'Tomorrow'}
          {turning ? ` · turns ${turning}` : ''}
          {event.via ? ` · ${event.via.label}` : ''}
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
          <Button title={`Message ${contact}`} variant="accent" onPress={send} />
          <Text variant="caption" style={{ color: t.onPrimary, opacity: 0.6 }}>
            A note is drafted for you. Opens WhatsApp, or your share sheet if you don&apos;t use it.
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

/** Christmas, a shared birthday and the like: said once, with a Message button for each person. */
export function SharedMomentCard({ events }: { events: UpcomingEvent[] }) {
  const t = useTheme();
  const router = useRouter();
  const [first] = events;
  const isToday = first.daysUntil === 0;
  const day = EVENT_TYPE_META[first.event_type].label;
  const withPeople = events.filter((e) => e.person);
  const names = withPeople.map((e) => getPersonDisplayName(e.person));
  const birthdays = first.event_type === 'birthday';

  return (
    <Card tone="ink" style={{ gap: Spacing.md, paddingVertical: Spacing.xl }}>
      <Text variant="eyebrow" style={{ color: eyebrowColor(t) }}>
        {isToday ? 'Today' : 'Tomorrow'}
      </Text>
      <Text variant="title" style={{ color: t.onPrimary }}>
        {birthdays ? (
          <>
            {isToday ? "It's " : ''}
            <Em>{joinNames(names)}&apos;s</Em> birthday{isToday ? '.' : ' is tomorrow.'}
          </>
        ) : isToday ? (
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
          {birthdays ? null : <Text style={{ color: t.onPrimary, opacity: 0.8 }}>{`Say hello to ${joinNames(names)}.`}</Text>}
          <View style={{ gap: Spacing.md }}>
            {withPeople.map((e, i) => (
              <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
                <Avatar person={e.person!} size={40} />
                <View style={{ flex: 1 }}>
                  <Text variant="label" numberOfLines={1} style={{ color: t.onPrimary }}>
                    {names[i]}
                  </Text>
                  {turningLabel(e) ? (
                    <Text variant="caption" style={{ color: t.onPrimary, opacity: 0.7 }}>
                      {turningLabel(e)}
                    </Text>
                  ) : null}
                </View>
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
