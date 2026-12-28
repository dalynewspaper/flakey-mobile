import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Switch, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useConnectionAction, useConnections, useCreatePerson, usePeople, type Person } from '@/features/data';
import { useTheme } from '@/hooks/use-theme';
import { connectedTo, linkFor, ROLE_LABELS, type ConnectionRole } from '@/lib/connections';
import { withUnknownYear } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { getPersonDisplayName, getPersonFullName, relationshipLabel } from '@/lib/people';
import { Avatar, Button, Card, Chip, ChipRow, Divider, ErrorNotice, Field, Loading, Row, Screen, SectionLabel, Text } from '@/ui';
import { DateField } from '@/ui/date-field';

const ROLES: ConnectionRole[] = ['child', 'son', 'daughter', 'partner', 'parent'];

/** Connect someone's child, partner or parent: pick a person you've saved, or add them with a name and birthday. */
export default function ConnectPersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTheme();
  const people = usePeople();
  const { links, isPending } = useConnections();
  const create = useCreatePerson();
  const action = useConnectionAction();

  const [role, setRole] = useState<ConnectionRole>('child');
  // When adding a parent: what this person is to them.
  const [childLabel, setChildLabel] = useState<'son' | 'daughter' | null>(null);
  const [mode, setMode] = useState<'new' | 'saved'>('new');
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [birthday, setBirthday] = useState<string | null>(null);
  const [yearKnown, setYearKnown] = useState(true);
  const [showInPeople, setShowInPeople] = useState(false);

  if (people.isPending || isPending) return <Loading />;
  const all = people.data ?? [];
  const person = all.find((p) => p.id === id);
  if (!person) {
    return (
      <Screen>
        <ErrorNotice error={people.error ?? new Error('This person no longer exists.')} />
      </Screen>
    );
  }

  const name = getPersonDisplayName(person);
  const connected = connectedTo(person.id, links, all);
  const taken = new Set([person.id, ...connected.map((c) => c.person.id)]);
  const q = query.trim().toLowerCase();
  const choices = all.filter((p) => !taken.has(p.id) && `${getPersonFullName(p)} ${p.nickname ?? ''}`.toLowerCase().includes(q));
  const busy = create.isPending || action.isPending;
  const failed = (e: unknown) => Alert.alert("Couldn't save that", e instanceof Error ? e.message : 'Please try again.');
  const done = () => {
    haptics.success();
    router.back();
  };

  const choose = (other: Person) =>
    action.mutate({ type: 'connect', link: linkFor(person.id, other.id, role, childLabel) }, { onSuccess: done, onError: failed });

  const addNew = async () => {
    if (!newName.trim()) return setNameError('Add their name.');
    try {
      const { person: added } = await create.mutateAsync({
        firstName: newName,
        relationshipType: 'other',
        birthday: birthday && !yearKnown ? withUnknownYear(birthday) : birthday,
      });
      try {
        await action.mutateAsync({
          type: 'connect',
          link: linkFor(person.id, added.id, role, childLabel),
          unlist: showInPeople ? undefined : added.id,
        });
      } catch {
        // They are saved, so don't invite a second copy.
        Alert.alert(
          `${added.first_name} is saved`,
          `But we couldn't finish connecting them to ${name}. You'll find them in People, or on this page.`,
        );
        router.back();
        return;
      }
      done();
    } catch (e) {
      failed(e);
    }
  };

  const disconnect = (linkId: string, other: Person) =>
    Alert.alert(`Disconnect ${getPersonDisplayName(other)} from ${name}?`, 'Both stay in Flakey with all their dates.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: () => action.mutate({ type: 'disconnect', id: linkId }, { onError: failed }),
      },
    ]);

  return (
    <Screen>
      {connected.length > 0 ? (
        <View style={{ gap: Spacing.sm }}>
          <SectionLabel>{`Connected to ${name}`}</SectionLabel>
          <Card style={{ paddingVertical: Spacing.xs }}>
            {connected.map(({ link, person: other, role: r }, i) => (
              <View key={link.id}>
                {i > 0 ? <Divider /> : null}
                <Row
                  leading={<Avatar person={other} />}
                  title={getPersonDisplayName(other)}
                  subtitle={ROLE_LABELS[r]}
                  action={
                    <Button
                      title="Disconnect"
                      variant="ghost"
                      accessibilityLabel={`Disconnect ${getPersonDisplayName(other)}`}
                      disabled={busy}
                      onPress={() => disconnect(link.id, other)}
                    />
                  }
                />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <View style={{ gap: Spacing.sm }}>
        <Text variant="label">Who are they to {name}?</Text>
        <ChipRow>
          {ROLES.map((r) => (
            <Chip key={r} label={ROLE_LABELS[r]} selected={role === r} onPress={() => setRole(r)} />
          ))}
        </ChipRow>
      </View>

      {role === 'parent' ? (
        <View style={{ gap: Spacing.sm }}>
          <Text variant="label">And {name} is their</Text>
          <ChipRow>
            {([null, 'son', 'daughter'] as const).map((l) => (
              <Chip key={l ?? 'child'} label={ROLE_LABELS[l ?? 'child']} selected={childLabel === l} onPress={() => setChildLabel(l)} />
            ))}
          </ChipRow>
        </View>
      ) : null}

      <ChipRow>
        <Chip label="Someone new" selected={mode === 'new'} onPress={() => setMode('new')} />
        <Chip label="Already in Flakey" selected={mode === 'saved'} onPress={() => setMode('saved')} />
      </ChipRow>

      {mode === 'new' ? (
        <>
          <Field
            label="Name"
            value={newName}
            onChangeText={(v) => {
              setNewName(v);
              setNameError(null);
            }}
            placeholder="Their first name"
            autoCapitalize="words"
            autoCorrect={false}
            error={nameError}
          />
          <DateField label="Birthday (optional)" value={birthday} onChange={setBirthday} placeholder="Add their birthday" />
          {birthday ? <SwitchRow label="I know the year they were born" value={yearKnown} onChange={setYearKnown} t={t} /> : null}
          <SwitchRow
            label="Also show in People"
            hint={
              showInPeople
                ? 'For someone who matters to you in their own right, like a niece or nephew.'
                : `Kept on ${name}'s page. You still get birthday reminders.`
            }
            value={showInPeople}
            onChange={setShowInPeople}
            t={t}
          />
          <Button title={`Add to ${name}'s page`} onPress={addNew} loading={busy} />
        </>
      ) : (
        <>
          <Field value={query} onChangeText={setQuery} placeholder="Search" autoCorrect={false} accessibilityLabel="Search people" />
          {choices.length === 0 ? (
            <Text muted>{q ? `No one matches “${query.trim()}”.` : 'No one left to choose from.'}</Text>
          ) : (
            <Card style={{ paddingVertical: Spacing.xs }}>
              {choices.map((p, i) => (
                <View key={p.id}>
                  {i > 0 ? <Divider /> : null}
                  <Row
                    leading={<Avatar person={p} />}
                    title={getPersonFullName(p)}
                    subtitle={relationshipLabel(p.relationship_type)}
                    onPress={busy ? undefined : () => choose(p)}
                  />
                </View>
              ))}
            </Card>
          )}
        </>
      )}
      <Text variant="caption" muted style={{ textAlign: 'center' }}>
        Only you can see these connections. They are never shared with your groups.
      </Text>
    </Screen>
  );
}

function SwitchRow({
  label,
  hint,
  value,
  onChange,
  t,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (on: boolean) => void;
  t: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="label">{label}</Text>
        {hint ? (
          <Text variant="caption" muted>
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: t.primary }}
        thumbColor={value ? t.onPrimary : undefined}
        accessibilityLabel={label}
      />
    </View>
  );
}
