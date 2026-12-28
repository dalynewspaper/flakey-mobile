import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { useGroup, useGroupAction, type Group, type MyDetails } from '@/features/groups';
import { missingDetail, MyDetailsFields, useMyStartingDetails } from '@/features/my-details';
import { useTheme } from '@/hooks/use-theme';
import { groupError } from '@/lib/groups';
import { haptics } from '@/lib/haptics';
import { Button, Loading, Screen, Text } from '@/ui';

/** Change what one group sees about you. */
export default function MyGroupDetailsScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const group = useGroup(groupId);
  const { ready, start } = useMyStartingDetails(groupId);
  if (!ready || !group.data) return <Loading />;
  return <EditMe group={group.data} start={start} />;
}

function EditMe({ group, start }: { group: Group; start: MyDetails }) {
  const router = useRouter();
  const t = useTheme();
  const action = useGroupAction();
  const [me, setMe] = useState(start);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const problem = missingDetail(me, group.kind);
    setError(problem);
    if (problem) return;
    action.mutate(
      { type: 'updateMe', groupId: group.id, kind: group.kind, me },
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
    <Screen>
      <Text muted>This is what {group.name} sees about you.</Text>
      <MyDetailsFields kind={group.kind} value={me} onChange={setMe} />
      {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}
      <Button title="Save" onPress={submit} loading={action.isPending} />
    </Screen>
  );
}
