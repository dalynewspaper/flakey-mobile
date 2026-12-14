import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeDaysUntil, getNextOccurrence } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';
import { draftMessage } from '@/lib/whatsapp';
import { DaysBadge, Row, Text } from '@/ui';

import type { UpcomingEvent } from './data';
import { openWhatsApp } from './whatsapp';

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

/** Set `messageable` to show a WhatsApp button for dates tied to a person. */
export function UpcomingRow({ event, messageable }: { event: UpcomingEvent; messageable?: boolean }) {
  const router = useRouter();
  const t = useTheme();
  const next = getNextOccurrence(event.date_value!, event.date_type);
  const who = event.person ? getPersonDisplayName(event.person) : null;
  return (
    <Row
      onPress={() => router.push({ pathname: '/date/edit', params: { id: event.id } })}
      leading={<DateTile date={next} />}
      title={event.title}
      titleLines={messageable ? 2 : 1}
      subtitle={[who, event.date_type === 'exact_date' ? 'One-off' : null].filter(Boolean).join(' · ') || undefined}
      trailing={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          {messageable && who ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Message ${who} on WhatsApp`}
              hitSlop={8}
              onPress={() => openWhatsApp(draftMessage(who, { eventType: event.event_type, daysUntil: event.daysUntil }))}
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: t.border,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.6 : 1,
              })}>
              <FontAwesome name="whatsapp" size={18} color={t.textStrong} />
            </Pressable>
          ) : null}
          <DaysBadge days={event.daysUntil} label={describeDaysUntil(event.daysUntil)} />
        </View>
      }
    />
  );
}
