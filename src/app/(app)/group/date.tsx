import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Switch, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useGroup, useGroupAction, type Group, type GroupDate } from '@/features/groups';
import { useTheme } from '@/hooks/use-theme';
import { EVENT_TYPE_META, type EventType } from '@/lib/dates';
import { groupError } from '@/lib/groups';
import { haptics } from '@/lib/haptics';
import { getPersonFullName } from '@/lib/people';
import { Button, Chip, ChipRow, ErrorNotice, Field, Loading, Screen, Text } from '@/ui';
import { DateField } from '@/ui/date-field';

/** Holidays are already the same for everyone, and birthdays come from members. */
const TYPES: EventType[] = ['anniversary', 'custom'];

/** Add (no dateId) or change a date the whole group is reminded about. */
export default function GroupDateScreen() {
  const { groupId, dateId } = useLocalSearchParams<{ groupId: string; dateId?: string }>();
  const group = useGroup(groupId);
  if (group.isPending) return <Loading />;
  const date = group.data?.dates.find((d) => d.id === dateId);
  if (!group.data || (dateId && !date)) {
    return (
      <Screen>
        <ErrorNotice error={group.error ?? new Error('This date is no longer shared.')} />
      </Screen>
    );
  }
  return <DateForm group={group.data} date={date} />;
}

function DateForm({ group, date }: { group: Group; date?: GroupDate }) {
  const router = useRouter();
  const t = useTheme();
  const action = useGroupAction();
  const [type, setType] = useState<EventType>(date?.event_type ?? 'anniversary');
  const [title, setTitle] = useState(date?.title ?? '');
  const [value, setValue] = useState<string | null>(date?.date_value ?? null);
  const [memberId, setMemberId] = useState<string | null>(date?.member_id ?? null);
  const [repeats, setRepeats] = useState(date ? date.date_type === 'recurring_annual' : true);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!title.trim()) return setError('Give this date a name.');
    if (!value) return setError('Pick a date.');
    setError(null);
    action.mutate(
      {
        type: 'saveDate',
        groupId: group.id,
        dateId: date?.id,
        memberId,
        title,
        eventType: type,
        dateType: repeats ? 'recurring_annual' : 'exact_date',
        dateValue: value,
      },
      {
        onSuccess: () => {
          haptics.success();
          router.back();
        },
        onError: (e) => Alert.alert("Couldn't save", groupError(e)),
      },
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: date ? 'Edit group date' : 'New group date' }} />
      <Screen>
        <Text muted>Everyone in {group.name} will see this and get a reminder.</Text>
        <View style={{ gap: Spacing.sm }}>
          <Text variant="label">What kind of day?</Text>
          <ChipRow>
            {TYPES.map((x) => (
              <Chip key={x} label={EVENT_TYPE_META[x].label} selected={x === type} onPress={() => setType(x)} />
            ))}
          </ChipRow>
        </View>
        <Field
          label="Name"
          value={title}
          onChangeText={setTitle}
          placeholder={type === 'anniversary' ? "e.g. Mum and Dad's anniversary" : 'e.g. Summer barbecue'}
          autoCapitalize="sentences"
          maxLength={120}
          returnKeyType="done"
        />
        <DateField label="Date" value={value} onChange={setValue} />
        <View style={{ gap: Spacing.sm }}>
          <Text variant="label">Who is it about?</Text>
          <ChipRow>
            <Chip label="Everyone" selected={memberId === null} onPress={() => setMemberId(null)} />
            {group.members.map((m) => (
              <Chip key={m.id} label={getPersonFullName(m)} selected={memberId === m.id} onPress={() => setMemberId(m.id)} />
            ))}
          </ChipRow>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md }}>
          <Text variant="label">Repeats every year</Text>
          <Switch
            value={repeats}
            onValueChange={setRepeats}
            trackColor={{ true: t.primary }}
            thumbColor={repeats ? t.onPrimary : undefined}
            accessibilityLabel="Repeats every year"
          />
        </View>
        {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}
        <Button title={date ? 'Save changes' : 'Share with the group'} onPress={submit} loading={action.isPending} />
      </Screen>
    </>
  );
}
