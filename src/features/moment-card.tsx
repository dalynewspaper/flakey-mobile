import { View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { EVENT_TYPE_META, upcomingAge } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';
import { Button, Card, Em, Text } from '@/ui';

import type { UpcomingEvent } from './data';
import { draftFor, sendMessage } from './messaging';

/**
 * The day itself (or the day before): one big line and a Message button with
 * a drafted note, so acting on a reminder is a single tap.
 */
export function MomentCard({ event }: { event: UpcomingEvent }) {
  const t = useTheme();
  const name = event.person ? getPersonDisplayName(event.person) : null;
  const isToday = event.daysUntil === 0;
  const turning = event.event_type === 'birthday' && event.person?.birthday ? upcomingAge(event.person.birthday) : null;
  const what = event.event_type === 'custom' ? event.title : EVENT_TYPE_META[event.event_type].label.toLowerCase();

  const send = () =>
    sendMessage(
      draftFor({
        personName: name,
        eventType: event.event_type,
        eventTitle: event.title,
        daysUntil: event.daysUntil,
        birthday: event.person?.birthday,
      }),
      event.person?.phone,
    );

  return (
    <Card tone="ink" style={{ gap: Spacing.md, paddingVertical: Spacing.xl }}>
      <Text variant="eyebrow" style={{ color: t.accent }}>
        {isToday ? 'Today' : 'Tomorrow'}
        {turning ? ` · turns ${turning}` : ''}
      </Text>
      <Text variant="title" style={{ color: t.onPrimary }}>
        {name ? (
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
