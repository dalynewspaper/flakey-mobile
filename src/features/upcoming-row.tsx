import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeDaysUntil, EVENT_TYPE_META, formatDate, getNextOccurrence } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';
import { joinNames } from '@/lib/sharedDays';
import { Avatar, DaysBadge, Row, Text } from '@/ui';
import { ChatIcon } from '@/ui/icons';
import { SwipeRow } from '@/ui/swipe-row';

import type { UpcomingEvent } from './data';
import { openComposer } from './messaging';
import { turningLabel } from './moment-card';
import { usePersonQuickActions } from './quick-actions';

/** Calendar-leaf tile: the day in serif, the month in small caps. */
function DateTile({ date }: { date: Date }) {
  const t = useTheme();
  return (
    <View
      style={{
        width: 46,
        height: 50,
        borderRadius: Radius.sm,
        borderWidth: 1,
        borderColor: t.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text
        style={{
          fontFamily: Fonts.display,
          fontSize: 24,
          lineHeight: 26,
          color: t.textStrong,
        }}>
        {date.getDate()}
      </Text>
      <Text
        style={{
          fontFamily: Fonts.bodySemiBold,
          fontSize: 10,
          lineHeight: 12,
          letterSpacing: 1,
          color: t.textMuted,
        }}>
        {formatDate(date, { month: 'short' }).toUpperCase()}
      </Text>
    </View>
  );
}

function MessageButton({ event, name }: { event: UpcomingEvent; name: string }) {
  const router = useRouter();
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Message ${name}`}
      hitSlop={8}
      onPress={() => openComposer(router, { personId: event.person_id, eventId: event.id })}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: t.border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.6 : 1,
        transform: [{ scale: pressed ? 0.92 : 1 }],
      })}>
      <ChatIcon color={t.textStrong} />
    </Pressable>
  );
}

export type Triage = { done: () => void; snooze?: () => void };

export const triageActions = (triage: Triage) => ({
  start: { label: 'Done', onPress: triage.done, tone: 'accent' as const },
  end: triage.snooze ? { label: 'Snooze', onPress: triage.snooze, tone: 'ink' as const } : undefined,
});

/**
 * Christmas for five people is one row. Tap to see who, with a Message button
 * for each. Swiping on Today marks the whole day done or snoozed; swiping one
 * person marks just them. People who share a birthday get a row like this too.
 */
export function SharedDayRow({
  events,
  triage,
  triageOne,
}: {
  events: UpcomingEvent[];
  triage?: Triage;
  /** Done and Snooze for one person, once the row is open. */
  triageOne?: (event: UpcomingEvent) => Triage;
}) {
  const [open, setOpen] = useState(false);
  const quick = usePersonQuickActions();
  const [first] = events;
  const names = events.flatMap((e) => (e.person ? [getPersonDisplayName(e.person)] : []));
  const swipe = triage ? triageActions(triage) : {};
  const birthdays = first.event_type === 'birthday';
  return (
    <View>
      <SwipeRow {...swipe}>
        <Row
          onPress={() => setOpen(!open)}
          expanded={open}
          leading={<DateTile date={getNextOccurrence(first)} />}
          title={birthdays ? joinNames(names, 2) : EVENT_TYPE_META[first.event_type].label}
          subtitle={birthdays ? 'Share a birthday' : joinNames(names, 2) || undefined}
          trailing={<DaysBadge days={first.daysUntil} label={describeDaysUntil(first.daysUntil)} />}
        />
      </SwipeRow>
      {open ? (
        <View style={{ paddingLeft: Spacing.xl }}>
          {events.map((e) => {
            const name = e.person ? getPersonDisplayName(e.person) : null;
            return (
              <SwipeRow key={e.id} {...(triageOne ? triageActions(triageOne(e)) : {})}>
                <Row
                  href={
                    e.person_id
                      ? { pathname: '/person/[id]', params: { id: e.person_id } }
                      : { pathname: '/date/edit', params: { id: e.id } }
                  }
                  menu={quick(e.person, e.id).menu}
                  leading={e.person ? <Avatar person={e.person} size={36} /> : undefined}
                  title={name ?? e.title}
                  subtitle={[turningLabel(e), e.via?.label].filter(Boolean).join(' · ') || undefined}
                  action={name ? <MessageButton event={e} name={name} /> : undefined}
                />
              </SwipeRow>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/**
 * A date in a list. Tapping opens the person's page (or the date itself when
 * it isn't tied to anyone). On a person's own page, pass `onPerson` so rows
 * open the date and show "Every year" instead of repeating the name.
 * Set `messageable` to show a Message button for dates tied to a person;
 * skipped for today and tomorrow, where Today's big card already has one.
 */
export function UpcomingRow({
  event,
  messageable,
  onPerson,
  triage,
}: {
  event: UpcomingEvent;
  messageable?: boolean;
  onPerson?: boolean;
  /** Today's list: swipe right for Done, left to snooze until tomorrow, in place of Call and Message. */
  triage?: Triage;
}) {
  const quick = usePersonQuickActions();
  const next = getNextOccurrence(event);
  const who = event.person ? getPersonDisplayName(event.person) : null;
  const opensPerson = !!event.person_id && !onPerson;
  // On a person's own page the rows are their dates, so no person shortcuts there.
  const actions = onPerson ? quick(null) : quick(event.person, event.id);
  return (
    <SwipeRow start={triage ? triageActions(triage).start : actions.start} end={triage ? triageActions(triage).end : actions.end}>
      <Row
        href={
          opensPerson
            ? { pathname: '/person/[id]', params: { id: event.person_id! } }
            : { pathname: '/date/edit', params: { id: event.id } }
        }
        menu={opensPerson ? actions.menu : undefined}
        leading={<DateTile date={next} />}
        title={event.title}
        titleLines={messageable ? 2 : 1}
        subtitle={
          onPerson
            ? event.date_type === 'exact_date'
              ? 'One-off'
              : 'Every year'
            : [event.via?.label ?? who, event.date_type === 'exact_date' ? 'One-off' : null].filter(Boolean).join(' · ') || undefined
        }
        trailing={<DaysBadge days={event.daysUntil} label={describeDaysUntil(event.daysUntil)} />}
        action={
          messageable && who && event.daysUntil > 1 ? <MessageButton event={event} name={event.via?.contact?.name ?? who} /> : undefined
        }
      />
    </SwipeRow>
  );
}
