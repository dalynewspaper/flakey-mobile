import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Switch, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import {
  useConnections,
  useDeleteEvent,
  useEvent,
  useEvents,
  useHolidayCountry,
  usePeople,
  useSaveEvent,
  type FlakeyEvent,
} from '@/features/data';
import { openComposer } from '@/features/messaging';
import { useTheme } from '@/hooks/use-theme';
import { suggestEventTypes } from '@/lib/autoDates';
import { EVENT_TYPE_META, type DateType, type EventType } from '@/lib/dates';
import { HOLIDAY_COUNTRIES, isMovingHoliday } from '@/lib/holidays';
import { getPersonDisplayName } from '@/lib/people';
import { isListed } from '@/lib/connections';
import { haptics } from '@/lib/haptics';
import { Button, Chip, ChipRow, ErrorNotice, Field, Loading, Screen, Text } from '@/ui';
import { DateField } from '@/ui/date-field';

/** Add (no id) or edit (id) a key date. ?personId pre-selects the person. */
export default function EditDateScreen() {
  const { id, personId } = useLocalSearchParams<{ id?: string; personId?: string }>();
  const existing = useEvent(id);

  if (id && existing.isPending) return <Loading />;
  if (id && (existing.isError || !existing.data)) {
    return (
      <Screen>
        <ErrorNotice error={existing.error ?? new Error('This date no longer exists.')} />
      </Screen>
    );
  }
  return <DateForm event={existing.data ?? null} initialPersonId={personId ?? null} />;
}

function DateForm({ event, initialPersonId }: { event: FlakeyEvent | null; initialPersonId: string | null }) {
  const router = useRouter();
  const t = useTheme();
  const people = usePeople();
  const { via } = useConnections();
  const save = useSaveEvent();
  const remove = useDeleteEvent();

  const events = useEvents();
  const { country } = useHolidayCountry();
  // null until the user picks: a new date starts on the best suggestion for this person.
  const [pickedType, setPickedType] = useState<EventType | null>(event?.event_type ?? null);
  const [showAllTypes, setShowAllTypes] = useState(false);
  const [personId, setPersonId] = useState<string | null>(event ? event.person_id : initialPersonId);
  const [title, setTitle] = useState(event?.title ?? '');
  const [titleTouched, setTitleTouched] = useState(!!event);
  // null means "not picked": holidays then show their own date, which for Mother's and Father's Day moves each year.
  const [pickedDate, setPickedDate] = useState<string | null>(
    event && isMovingHoliday(event.event_type) && event.date_type === 'recurring_annual' ? null : (event?.date_value ?? null),
  );
  const [repeats, setRepeats] = useState<boolean>(event ? event.date_type === 'recurring_annual' : true);
  const [error, setError] = useState<string | null>(null);
  // With a person already chosen (e.g. opened from their page), show just their name; the full list is one tap away.
  const [choosingPerson, setChoosingPerson] = useState(false);

  const person = people.data?.find((p) => p.id === personId) ?? null;
  const personName = person ? getPersonDisplayName(person) : null;

  // Kinds of day that fit who this person is, minus the ones they already have.
  const existingTypes = (events.data ?? []).filter((e) => e.person_id === personId && e.id !== event?.id).map((e) => e.event_type);
  const { suggested, others } = suggestEventTypes(
    person ? { firstName: person.first_name, relationshipType: person.relationship_type } : null,
    existingTypes,
  );
  const eventType: EventType = pickedType ?? suggested[0] ?? 'birthday';
  const meta = EVENT_TYPE_META[eventType];
  const dateValue = pickedDate ?? (meta.fixedDate ? meta.getDefaultDate(country) : null);
  const typesShown = showAllTypes || others.includes(eventType) ? [...suggested, ...others] : suggested;

  // Like the web form: the title fills itself in until the user edits it.
  const displayTitle = titleTouched || !meta.autoTitle ? title : meta.buildTitle(personName);

  const submit = () => {
    if (!displayTitle.trim()) return setError('Give this date a name.');
    if (!dateValue) return setError('Pick a date.');
    setError(null);
    const dateType: DateType = repeats ? 'recurring_annual' : 'exact_date';
    save.mutate(
      {
        id: event?.id,
        personId,
        title: displayTitle,
        eventType,
        dateType,
        dateValue,
        importance: event?.importance ?? (eventType === 'birthday' ? 5 : 3),
      },
      {
        onSuccess: () => {
          haptics.success();
          router.back();
        },
        onError: (e) => Alert.alert("Couldn't save", e instanceof Error ? e.message : 'Please try again.'),
      },
    );
  };

  const confirmDelete = () => {
    haptics.warning();
    Alert.alert('Delete this date?', 'You will stop getting reminders for it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(event!.id, {
            onSuccess: () => router.back(),
            onError: (e) => Alert.alert("Couldn't delete", e instanceof Error ? e.message : ''),
          }),
      },
    ]);
  };

  return (
    <>
      <Stack.Screen options={{ title: event ? 'Edit key date' : 'New key date' }} />
      <Screen>
        {event?.person && event.date_value ? (
          <Button
            title={`Message ${(event.person_id && via.get(event.person_id)?.contact?.name) || getPersonDisplayName(event.person)}`}
            variant="accent"
            onPress={() => openComposer(router, { personId: event.person_id, eventId: event.id })}
          />
        ) : null}
        <View style={{ gap: Spacing.sm }}>
          <Text variant="label">What kind of day?</Text>
          <ChipRow>
            {typesShown.map((type) => (
              <Chip
                key={type}
                label={EVENT_TYPE_META[type].label}
                selected={eventType === type}
                onPress={() => {
                  setPickedType(type);
                  if (!event) setTitleTouched(false);
                  // Holidays fall on a set day: clear any picked date so theirs shows.
                  if (EVENT_TYPE_META[type].fixedDate || meta.fixedDate) setPickedDate(null);
                }}
              />
            ))}
            {!showAllTypes && !others.includes(eventType) && others.length > 0 ? (
              <Chip label="More…" onPress={() => setShowAllTypes(true)} />
            ) : null}
          </ChipRow>
        </View>

        {person && !choosingPerson ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md }}>
            <Text variant="label">For {personName}</Text>
            <Button
              title="Change"
              variant="ghost"
              onPress={() => setChoosingPerson(true)}
              style={{ minHeight: 40, paddingHorizontal: Spacing.md }}
            />
          </View>
        ) : (
          <View style={{ gap: Spacing.sm }}>
            <Text variant="label">For</Text>
            <ChipRow>
              <Chip label="No one in particular" selected={personId === null} onPress={() => setPersonId(null)} />
              {(people.data ?? [])
                .filter((p) => isListed(p) || p.id === personId)
                .map((p) => (
                  <Chip key={p.id} label={getPersonDisplayName(p)} selected={personId === p.id} onPress={() => setPersonId(p.id)} />
                ))}
            </ChipRow>
          </View>
        )}

        <Field
          label="Name"
          value={displayTitle}
          onChangeText={(v) => {
            setTitle(v);
            setTitleTouched(true);
            setError(null);
          }}
          placeholder="e.g. First date anniversary"
          returnKeyType="done"
          autoCapitalize="sentences"
        />

        <DateField
          label="Date"
          value={dateValue}
          onChange={(v) => {
            setPickedDate(v);
            setError(null);
          }}
          disabled={meta.fixedDate}
        />
        {meta.fixedDate ? (
          <Text variant="caption" muted>
            {isMovingHoliday(eventType)
              ? `Set for ${HOLIDAY_COUNTRIES[country].name}, and it moves each year. You can change the country in Settings.`
              : `${meta.label} falls on the same day for everyone, so the date is set for you.`}
          </Text>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md }}>
          <View style={{ flex: 1 }}>
            <Text variant="label">Repeats every year</Text>
            <Text variant="caption" muted>
              Turn off for one-off dates like a trip or a big move.
            </Text>
          </View>
          <Switch
            value={repeats}
            onValueChange={setRepeats}
            trackColor={{ true: t.primary }}
            thumbColor={repeats ? t.onPrimary : undefined}
            accessibilityLabel="Repeats every year"
          />
        </View>

        {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}
        <Button title={event ? 'Save changes' : 'Add key date'} onPress={submit} loading={save.isPending} />
        {event ? <Button title="Delete this date" variant="danger" onPress={confirmDelete} loading={remove.isPending} /> : null}
      </Screen>
    </>
  );
}
