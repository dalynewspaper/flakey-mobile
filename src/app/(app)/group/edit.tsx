import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useGroup, useGroupAction, type Group, type MyDetails } from '@/features/groups';
import { missingDetail, MyDetailsFields, useMyStartingDetails } from '@/features/my-details';
import { useTheme } from '@/hooks/use-theme';
import { GROUP_KINDS, groupError, type GroupKind } from '@/lib/groups';
import { haptics } from '@/lib/haptics';
import { Button, Chip, ChipRow, Field, Loading, Screen, Text } from '@/ui';

/** Start a group (no id) or rename one (id). */
export default function EditGroupScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const group = useGroup(id);
  const { ready, start } = useMyStartingDetails();
  if (!ready || (id && !group.data)) return <Loading />;
  return group.data ? <Rename group={group.data} /> : <Create start={start} />;
}

function Create({ start }: { start: MyDetails }) {
  const router = useRouter();
  const t = useTheme();
  const action = useGroupAction();
  const [kind, setKind] = useState<GroupKind>('family');
  const [name, setName] = useState('');
  const [me, setMe] = useState(start);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const problem = name.trim() ? missingDetail(me, kind) : 'Give the group a name.';
    setError(problem);
    if (problem) return;
    action.mutate(
      { type: 'create', name, kind, me },
      {
        onSuccess: (id) => {
          haptics.success();
          if (id) router.replace({ pathname: '/group/[id]', params: { id } });
          else router.back();
        },
        onError: (e) => Alert.alert("Couldn't start the group", groupError(e)),
      },
    );
  };

  return (
    <Screen>
      <View style={{ gap: Spacing.sm }}>
        <Text variant="label">Who is it for?</Text>
        <ChipRow>
          {GROUP_KINDS.map((k) => (
            <Chip key={k.value} label={k.label} selected={k.value === kind} onPress={() => setKind(k.value)} />
          ))}
        </ChipRow>
      </View>
      <Field
        label="Group name"
        value={name}
        onChangeText={setName}
        placeholder={GROUP_KINDS.find((k) => k.value === kind)?.example}
        autoCapitalize="words"
        maxLength={60}
        returnKeyType="done"
      />
      <MyDetailsFields kind={kind} value={me} onChange={setMe} />
      {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}
      <Button title="Start the group" onPress={submit} loading={action.isPending} />
      <Text variant="caption" muted style={{ textAlign: 'center' }}>
        Next, you&apos;ll get a link to share.
      </Text>
    </Screen>
  );
}

function Rename({ group }: { group: Group }) {
  const router = useRouter();
  const action = useGroupAction();
  const [name, setName] = useState(group.name);
  const save = () =>
    action.mutate(
      { type: 'rename', groupId: group.id, name },
      { onSuccess: () => router.back(), onError: (e) => Alert.alert("Couldn't rename it", groupError(e)) },
    );
  return (
    <>
      <Stack.Screen options={{ title: 'Rename group' }} />
      <Screen>
        <Field
          label="Group name"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          maxLength={60}
          autoFocus
          returnKeyType="done"
        />
        <Button title="Save" onPress={save} loading={action.isPending} disabled={!name.trim()} />
      </Screen>
    </>
  );
}
