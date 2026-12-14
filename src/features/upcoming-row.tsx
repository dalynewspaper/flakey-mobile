import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Fonts, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeDaysUntil, getNextOccurrence } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';
import { DaysBadge, Row, Text } from '@/ui';

import type { UpcomingEvent } from './data';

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
      <Text style={{ fontFamily: Fonts.display, fontSize: 24, lineHeight: 26, color: t.textStrong }}>{date.getDate()}</Text>
      <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: 10, lineHeight: 12, letterSpacing: 1, color: t.textMuted }}>
        {date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}
      </Text>
    </View>
  );
}

export function UpcomingRow({ event }: { event: UpcomingEvent }) {
  const router = useRouter();
  const next = getNextOccurrence(event.date_value!, event.date_type);
  const who = event.person ? getPersonDisplayName(event.person) : null;
  return (
    <Row
      onPress={() => router.push({ pathname: '/date/edit', params: { id: event.id } })}
      leading={<DateTile date={next} />}
      title={event.title}
      subtitle={[who, event.date_type === 'exact_date' ? 'One-off' : null].filter(Boolean).join(' · ') || undefined}
      trailing={<DaysBadge days={event.daysUntil} label={describeDaysUntil(event.daysUntil)} />}
    />
  );
}
