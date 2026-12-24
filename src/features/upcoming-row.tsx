import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Fonts, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeDaysUntil, getNextOccurrence } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';
import { DaysBadge, Row, Text } from '@/ui';
import { ChatIcon } from '@/ui/icons';
import { SwipeRow } from '@/ui/swipe-row';

import type { UpcomingEvent } from './data';
import { openComposer } from './messaging';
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
        {date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}
      </Text>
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
  triage?: { done: () => void; snooze?: () => void };
}) {
  const router = useRouter();
  const t = useTheme();
  const quick = usePersonQuickActions();
  const next = getNextOccurrence(event.date_value!, event.date_type);
  const who = event.person ? getPersonDisplayName(event.person) : null;
  const opensPerson = !!event.person_id && !onPerson;
  // On a person's own page the rows are their dates, so no person shortcuts there.
  const actions = onPerson ? quick(null) : quick(event.person, event.id);
  return (
    <SwipeRow
      start={triage ? { label: 'Done', onPress: triage.done, tone: 'accent' } : actions.start}
      end={triage ? (triage.snooze ? { label: 'Snooze', onPress: triage.snooze, tone: 'ink' } : undefined) : actions.end}>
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
            : [who, event.date_type === 'exact_date' ? 'One-off' : null].filter(Boolean).join(' · ') || undefined
        }
        trailing={<DaysBadge days={event.daysUntil} label={describeDaysUntil(event.daysUntil)} />}
        action={
          messageable && who && event.daysUntil > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Message ${who}`}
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
          ) : undefined
        }
      />
    </SwipeRow>
  );
}
