import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeDaysUntil, EVENT_TYPE_META, getNextOccurrence } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { getPersonDisplayName } from '@/lib/people';
import { joinNames } from '@/lib/sharedDays';
import { Avatar, Button, Card, Em, Text } from '@/ui';
import { SwipeRow } from '@/ui/swipe-row';

import type { UpcomingEvent } from './data';
import { openComposer } from './messaging';
import { turningLabel } from './moment-card';
import { triageActions, type Triage } from './upcoming-row';

const FACE = 44;
const MAX_FACES = 4;

/** Overlapping faces, each ringed in the banner's colour. */
function Faces({ events }: { events: UpcomingEvent[] }) {
  const t = useTheme();
  const extra = events.length - MAX_FACES;
  const ring = { borderWidth: 2, borderColor: t.accent, borderRadius: FACE, marginLeft: -Spacing.md };
  return (
    <View style={{ flexDirection: 'row', paddingLeft: Spacing.md - 2 }}>
      {events.slice(0, MAX_FACES).map((e) => (
        <View key={e.id} style={ring}>
          <Avatar person={e.person!} size={FACE} />
        </View>
      ))}
      {extra > 0 ? (
        <View style={ring}>
          <View
            style={{
              width: FACE,
              height: FACE,
              borderRadius: FACE / 2,
              backgroundColor: t.onAccent,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: 14, color: t.accent }}>+{extra}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * The next big day several people share: Christmas, Mother's Day, or two
 * birthdays at once. Shown on Today in the week before, one at a time. Tap to
 * see who, with a Message button each; swipe a person to mark just them done.
 */
export function OccasionBanner({
  events,
  triage,
  triageOne,
}: {
  events: UpcomingEvent[];
  triage: Triage;
  triageOne: (event: UpcomingEvent) => Triage;
}) {
  const t = useTheme();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [first] = events;
  const people = events.filter((e) => e.person);
  const names = people.map((e) => getPersonDisplayName(e.person));
  const meta = EVENT_TYPE_META[first.event_type];
  const birthdays = first.event_type === 'birthday';
  const when = `${describeDaysUntil(first.daysUntil)} · ${getNextOccurrence(first).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`;
  const headline = birthdays ? `${joinNames(names)} share a birthday` : meta.label;

  return (
    <Card style={{ backgroundColor: t.accent, borderWidth: 0, gap: Spacing.md }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${headline}. ${when}.${birthdays ? '' : ` ${joinNames(names)}.`}`}
        accessibilityHint={open ? 'Hides the people' : 'Shows the people, with a Message button for each'}
        onPress={() => {
          haptics.select();
          setOpen(!open);
        }}
        style={({ pressed }) => ({ gap: Spacing.md, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.md }}>
          <View style={{ flex: 1, gap: Spacing.xs }}>
            <Text variant="eyebrow" style={{ color: t.onAccent }}>
              {when}
            </Text>
            <Text variant="title" style={{ color: t.onAccent }}>
              {birthdays ? (
                <>
                  <Em>{joinNames(names)}</Em> share a birthday
                </>
              ) : (
                <Em>{meta.label}</Em>
              )}
            </Text>
            {birthdays || open ? null : (
              <Text variant="label" numberOfLines={2} style={{ color: t.onAccent }}>
                {joinNames(names, MAX_FACES)}
              </Text>
            )}
          </View>
          <Text style={{ fontSize: 34, lineHeight: 42 }}>{meta.emoji}</Text>
        </View>
        {open ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
            <Faces events={people} />
            <Text variant="caption" style={{ flex: 1, color: t.onAccent }}>
              Tap to message them
            </Text>
          </View>
        )}
      </Pressable>
      {open ? (
        <>
          {people.map((e, i) => (
            <SwipeRow
              key={e.id}
              background={t.accent}
              start={{ ...triageActions(triageOne(e)).start, tone: 'ink' }}
              end={triageActions(triageOne(e)).end}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${names[i]}`}
                  onPress={() => router.push({ pathname: '/person/[id]', params: { id: e.person_id! } })}
                  style={({ pressed }) => ({
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing.md,
                    opacity: pressed ? 0.6 : 1,
                  })}>
                  <Avatar person={e.person!} size={FACE} />
                  <View style={{ flex: 1 }}>
                    <Text variant="label" numberOfLines={1} style={{ color: t.onAccent }}>
                      {names[i]}
                    </Text>
                    {turningLabel(e) ? (
                      <Text variant="caption" style={{ color: t.onAccent }}>
                        {turningLabel(e)}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
                <Button
                  title="Message"
                  accessibilityLabel={`Message ${names[i]}`}
                  onPress={() => openComposer(router, { personId: e.person_id, eventId: e.id })}
                  style={{ minHeight: 44, paddingHorizontal: Spacing.lg }}
                />
              </View>
            </SwipeRow>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: Spacing.xl }}>
            {[
              { label: 'All done', onPress: triage.done },
              ...(triage.snooze ? [{ label: 'Snooze until tomorrow', onPress: triage.snooze }] : []),
            ].map((a) => (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                hitSlop={8}
                onPress={a.onPress}
                style={({ pressed }) => ({ paddingVertical: Spacing.sm, opacity: pressed ? 0.6 : 1 })}>
                <Text variant="label" style={{ color: t.onAccent, textDecorationLine: 'underline' }}>
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </Card>
  );
}
