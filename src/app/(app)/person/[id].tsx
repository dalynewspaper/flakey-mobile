import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { Alert, Platform, Pressable, Switch, TextInput, View } from 'react-native';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { AskBirthdayButton } from '@/features/ask-birthday';
import {
  sortUpcoming,
  useConnections,
  useEvents,
  usePerson,
  useSetRemindersMuted,
  useUpdatePerson,
  type UpcomingEvent,
} from '@/features/data';
import { callPhone, openComposer } from '@/features/messaging';
import { ConnectionsSection } from '@/features/connections-section';
import { MomentCard } from '@/features/moment-card';
import { PersonPhotos, ProfilePhoto } from '@/features/person-photos';
import { usePins } from '@/features/pinned-people';
import { UpcomingRow } from '@/features/upcoming-row';
import { useTheme } from '@/hooks/use-theme';
import { isListed } from '@/lib/connections';
import { birthdayFor, EVENT_TYPE_META, describeDaysUntil, formatDate, getNextOccurrence, parseDateOnly, upcomingAge } from '@/lib/dates';
import { getPersonDisplayName, relationshipLabel } from '@/lib/people';
import { formatPhone } from '@/lib/phone';
import { describeCadence, tierFor } from '@/lib/reminderPlan';
import { Button, Card, Divider, Em, ErrorNotice, Loading, Screen, SectionLabel, Text, useKeyboardBar } from '@/ui';

/**
 * A person's page: what's next for them, one-tap Message and Call, their key
 * dates, what you know about them, and whether to be reminded at all.
 */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTheme();
  const person = usePerson(id);
  const events = useEvents();
  const mute = useSetRemindersMuted();
  const pins = usePins();
  const { via: viaMap } = useConnections();

  const dates = useMemo(() => sortUpcoming(events.data?.filter((e) => e.person_id === id)), [events.data, id]);

  if (person.isPending) return <Loading />;
  if (person.isError || !person.data) {
    return (
      <Screen>
        <ErrorNotice error={person.error ?? new Error('This person no longer exists.')} onRetry={() => person.refetch()} />
      </Screen>
    );
  }

  const p = person.data;
  const name = getPersonDisplayName(p);
  const next = dates[0];
  const via = viaMap.get(p.id);
  // Some people have a birthday date but an empty birthday field (older web records).
  const birthday = p.birthday ?? dates.find((e) => e.event_type === 'birthday')?.date_value ?? null;
  const muted = p.reminders_muted;
  const pinned = pins.isPinned(p.id);

  const message = () => {
    const soon = next && next.daysUntil <= 7 ? next : undefined;
    openComposer(router, { personId: p.id, eventId: soon?.id });
  };

  const addDate = () => router.push({ pathname: '/date/edit', params: { personId: p.id } });

  return (
    <>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.lg }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={pinned ? `Unpin ${name} from Today` : `Pin ${name} to Today`}
                accessibilityState={{ selected: pinned }}
                hitSlop={10}
                onPress={() => pins.toggle(p.id)}>
                {Platform.OS === 'ios' ? (
                  <SymbolView name={pinned ? 'pin.fill' : 'pin'} tintColor={t.textStrong} size={20} />
                ) : (
                  <Text variant="label" style={{ color: t.textStrong }}>
                    {pinned ? 'Unpin' : 'Pin'}
                  </Text>
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                hitSlop={10}
                onPress={() => router.push({ pathname: '/person/edit', params: { id: p.id } })}>
                <Text variant="label" style={{ color: t.textStrong }}>
                  Edit
                </Text>
              </Pressable>
            </View>
          ),
        }}
      />
      <Screen>
        {/* 1. Header */}
        <View style={{ alignItems: 'center', gap: Spacing.xs, paddingTop: Spacing.sm }}>
          <ProfilePhoto person={p} name={name} />
          <Text variant="hero" style={{ textAlign: 'center', marginTop: Spacing.sm }}>
            {name}
          </Text>
          <Text muted style={{ textAlign: 'center' }}>
            {[isListed(p) ? relationshipLabel(p.relationship_type) : null, via?.label].filter(Boolean).join(' · ') || 'Other'}
          </Text>
        </View>

        {/* 2. Next moment */}
        {next && next.daysUntil <= 1 ? (
          <MomentCard event={next} />
        ) : (
          <NextUpCard next={next} name={name} onAddDate={addDate} hasBirthday={!!birthday} />
        )}

        {/* 3. Actions */}
        {/* On the day (or the day before) the black card already has Message, so only Call remains here. */}
        <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
          {!(next && next.daysUntil <= 1) ? (
            <Button title={via?.contact ? `Message ${via.contact.name}` : 'Message'} onPress={message} style={{ flex: 1 }} />
          ) : null}
          {p.phone ? <Button title="Call" variant="secondary" onPress={() => callPhone(p.phone!)} style={{ flex: 1 }} /> : null}
        </View>
        {!birthday && !via?.contact ? <AskBirthdayButton name={name} phone={p.phone} /> : null}

        {/* 4. Key dates */}
        <View style={{ gap: Spacing.sm }}>
          <SectionLabel>Key dates</SectionLabel>
          {dates.length > 0 ? (
            <Card style={{ paddingVertical: Spacing.xs }}>
              {dates.map((e, i) => (
                <View key={e.id}>
                  {i > 0 ? <Divider /> : null}
                  <UpcomingRow event={e} onPerson />
                </View>
              ))}
            </Card>
          ) : null}
          <Button title="+ Add a date" variant="ghost" onPress={addDate} />
        </View>

        {/* 5. Family */}
        <ConnectionsSection person={p} name={name} />

        {/* 6. Photos */}
        <PersonPhotos person={p} name={name} />

        {/* 7. About */}
        <View style={{ gap: Spacing.sm }}>
          <SectionLabel>About</SectionLabel>
          <Card style={{ paddingVertical: Spacing.xs }}>
            {birthday ? <AboutRow label="Birthday" value={birthdayLine(birthday)} /> : null}
            {p.phone ? (
              <>
                {birthday ? <Divider /> : null}
                <AboutRow label="Mobile" value={formatPhone(p.phone)} onPress={() => callPhone(p.phone!)} />
              </>
            ) : null}
            {p.location_city ? (
              <>
                <Divider />
                <AboutRow label="Lives in" value={[p.location_city, p.location_country].filter(Boolean).join(', ')} />
              </>
            ) : null}
            {birthday || p.phone || p.location_city ? <Divider /> : null}
            <AboutRow
              label="In Flakey since"
              value={new Date(p.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            />
          </Card>
          {/* Keyed on the saved note, so an edit made elsewhere resets the field. */}
          <NotesCard key={p.notes ?? ''} personId={p.id} notes={p.notes} />
        </View>

        {/* 8. Reminders */}
        <View style={{ gap: Spacing.sm }}>
          <SectionLabel>Reminders</SectionLabel>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="label">Remind me about {name}</Text>
                <Text variant="caption" muted>
                  {muted
                    ? 'Off. Their dates stay in Flakey, but no reminders by notification or email.'
                    : `${describeCadence(tierFor(p.relationship_type))}.`}
                </Text>
              </View>
              <Switch
                value={!muted}
                onValueChange={(on) =>
                  mute.mutate(
                    { id: p.id, muted: !on },
                    { onError: (e) => Alert.alert("Couldn't change reminders", e instanceof Error ? e.message : 'Please try again.') },
                  )
                }
                trackColor={{ true: t.primary }}
                thumbColor={!muted ? t.onPrimary : undefined}
                accessibilityLabel={`Remind me about ${name}`}
              />
            </View>
          </Card>
        </View>
      </Screen>
    </>
  );
}

function birthdayLine(birthday: string): string {
  const born = parseDateOnly(birthday);
  const age = upcomingAge(birthday);
  const day = formatDate(born, { day: 'numeric', month: 'long' });
  return age ? `${day}, ${born.getFullYear()} · turns ${age}` : day;
}

/** "Birthday in 9 days", the date, and the age they turn. */
function NextUpCard({
  next,
  name,
  hasBirthday,
  onAddDate,
}: {
  next: UpcomingEvent | undefined;
  name: string;
  hasBirthday: boolean;
  onAddDate: () => void;
}) {
  const t = useTheme();
  if (!next) {
    return (
      <Card tone="surface" style={{ gap: Spacing.md, paddingVertical: Spacing.xl }}>
        <Text variant="title">No dates yet</Text>
        <Text muted>
          {hasBirthday ? `Add an anniversary or another day that matters to ${name}.` : `Add ${name}'s birthday, or ask them for it.`}
        </Text>
        <Button title="Add a date" variant="secondary" onPress={onAddDate} />
      </Card>
    );
  }
  const what = next.event_type === 'custom' ? next.title : EVENT_TYPE_META[next.event_type].label;
  const when = getNextOccurrence(next);
  const nextBirthday = next.event_type === 'birthday' ? birthdayFor(next) : null;
  const turning = nextBirthday ? upcomingAge(nextBirthday) : null;
  const soon = next.daysUntil <= 7;
  return (
    <Card style={{ gap: Spacing.xs, paddingVertical: Spacing.xl }}>
      <Text variant="eyebrow" muted>
        Next up
      </Text>
      <Text variant="title">
        {what} <Em>{describeDaysUntil(next.daysUntil).toLowerCase()}</Em>
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        <Text muted>
          {formatDate(when, { weekday: 'short', day: 'numeric', month: 'long' })}
          {turning ? ` · turns ${turning}` : ''}
        </Text>
        {soon ? (
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.accent, borderWidth: 1, borderColor: t.textStrong }} />
        ) : null}
      </View>
    </Card>
  );
}

function AboutRow({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: Spacing.md,
        paddingVertical: Spacing.md,
        opacity: pressed ? 0.6 : 1,
      })}>
      <Text muted>{label}</Text>
      <Text variant="label" style={{ color: onPress ? t.textStrong : t.text, textAlign: 'right', flexShrink: 1 }}>
        {value}
      </Text>
    </Pressable>
  );
}

/** Notes you can change right here; saved when you leave the field. */
function NotesCard({ personId, notes }: { personId: string; notes: string | null }) {
  const t = useTheme();
  const update = useUpdatePerson();
  const [value, setValue] = useState(notes ?? '');
  const keyboardBar = useKeyboardBar();

  const save = () => {
    if ((notes ?? '') === value.trim()) return;
    update.mutate(
      { id: personId, notes: value },
      { onError: (e) => Alert.alert("Couldn't save the note", e instanceof Error ? e.message : 'Please try again.') },
    );
  };

  return (
    <>
      <TextInput
        value={value}
        onChangeText={setValue}
        onBlur={save}
        inputAccessoryViewID={keyboardBar.id}
        selectionColor={t.textStrong}
        placeholder="Notes: little things worth remembering"
        placeholderTextColor={t.textMuted}
        multiline
        accessibilityLabel="Notes"
        style={{
          minHeight: 96,
          borderRadius: Radius.lg,
          borderWidth: 1,
          borderColor: t.border,
          backgroundColor: t.card,
          padding: Spacing.lg,
          fontFamily: Fonts.body,
          fontSize: 16,
          lineHeight: 23,
          color: t.textStrong,
          textAlignVertical: 'top',
        }}
      />
      {keyboardBar.bar}
    </>
  );
}
