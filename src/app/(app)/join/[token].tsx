import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useGroupAction, useInvitePreview, type InvitePreview, type MyDetails } from '@/features/groups';
import { missingDetail, MyDetailsFields, useMyStartingDetails } from '@/features/my-details';
import { clearPendingJoin } from '@/features/pending-join';
import { useMyPhone, usePhoneLinkReady } from '@/features/phone-link';
import { useTheme } from '@/hooks/use-theme';
import { groupError, inviteTokenFrom, peopleCount } from '@/lib/groups';
import { haptics } from '@/lib/haptics';
import { getPushStatus, registerForPush } from '@/lib/push';
import { useAuth } from '@/providers/auth';
import { Button, EmptyState, ErrorNotice, Loading, Screen, Text } from '@/ui';

/** Opened from an invite: confirm your own name and birthday, then join. */
export default function JoinGroupScreen() {
  const { token: raw } = useLocalSearchParams<{ token: string }>();
  const token = inviteTokenFrom(raw);
  const router = useRouter();
  const preview = useInvitePreview(token);
  const { ready, start } = useMyStartingDetails();
  const [joined, setJoined] = useState<string | null>(null);

  useEffect(clearPendingJoin, []);

  const p = preview.data;
  const groupId = joined ?? p?.joined_group_id;
  if (groupId) return <Joined groupId={groupId} name={p?.name ?? 'the group'} />;
  if (!token || p?.found === false) {
    return (
      <Screen>
        <EmptyState
          title="This invite no longer works"
          body="Ask whoever sent it for a new link."
          action={<Button title="Close" variant="secondary" onPress={() => leaveScreen(router)} />}
        />
      </Screen>
    );
  }
  if (preview.isError) {
    return (
      <Screen>
        <ErrorNotice error={new Error('Check your connection and try again.')} onRetry={() => preview.refetch()} />
      </Screen>
    );
  }
  if (!p || !ready) return <Loading />;
  return <JoinForm token={token} preview={p} start={start} onJoined={setJoined} />;
}

/** From a link there may be nothing underneath to go back to. */
function leaveScreen(router: ReturnType<typeof useRouter>) {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function JoinForm({
  token,
  preview,
  start,
  onJoined,
}: {
  token: string;
  preview: InvitePreview;
  start: MyDetails;
  onJoined: (groupId: string) => void;
}) {
  const t = useTheme();
  const router = useRouter();
  const action = useGroupAction();
  const [me, setMe] = useState(start);
  const [error, setError] = useState<string | null>(null);
  const kind = preview.kind ?? 'friends';

  const submit = () => {
    const problem = missingDetail(me, kind);
    setError(problem);
    if (problem) return;
    action.mutate(
      { type: 'join', token, kind, me },
      {
        onSuccess: (id) => {
          haptics.success();
          if (id) onJoined(id);
        },
        onError: (e) => Alert.alert("Couldn't join", groupError(e)),
      },
    );
  };

  return (
    <Screen>
      <View style={{ gap: Spacing.sm }}>
        <Text variant="eyebrow" muted>
          {peopleCount(preview.member_count ?? 1)} so far
        </Text>
        <Text variant="title">Join {preview.name}</Text>
        <Text muted>
          {preview.started_by ?? 'Someone'} started this group so nobody misses a birthday. Check your details, and everyone gets a reminder
          for yours.
        </Text>
      </View>
      <MyDetailsFields kind={kind} value={me} onChange={setMe} />
      {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}
      <View style={{ gap: Spacing.sm }}>
        <Button title={`Join ${preview.name}`} onPress={submit} loading={action.isPending} />
        <Button title="Not now" variant="ghost" onPress={() => leaveScreen(router)} disabled={action.isPending} />
      </View>
    </Screen>
  );
}

function Joined({ groupId, name }: { groupId: string; name: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [canAsk, setCanAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const phoneReady = usePhoneLinkReady();
  const myPhone = useMyPhone();
  const canConfirm = phoneReady && myPhone.data === null;

  // People who arrive by invite skip the welcome, which is where reminders are normally turned on.
  useEffect(() => {
    getPushStatus()
      .then((s) => setCanAsk(s === 'undetermined'))
      .catch(() => undefined);
  }, []);

  const turnOn = async () => {
    if (!user) return;
    setBusy(true);
    await registerForPush(user.id, { prompt: true }).catch(() => undefined);
    setBusy(false);
    setCanAsk(false);
  };

  return (
    <Screen>
      <View style={{ gap: Spacing.sm, paddingVertical: Spacing.lg }}>
        <Text variant="title">You&apos;re in {name}.</Text>
        <Text muted>Everyone&apos;s birthdays are now in your people, and you&apos;ll get a reminder before each one.</Text>
      </View>
      <View style={{ gap: Spacing.sm }}>
        {canAsk ? <Button title="Turn on reminders" onPress={turnOn} loading={busy} /> : null}
        <Button
          title="See the group"
          variant={canAsk ? 'secondary' : 'primary'}
          onPress={() => router.replace({ pathname: '/group/[id]', params: { id: groupId } })}
        />
        {canConfirm ? <Button title="Confirm your number" variant="ghost" onPress={() => router.push('/phone')} /> : null}
        <Button title="Done" variant="ghost" onPress={() => leaveScreen(router)} />
      </View>
    </Screen>
  );
}
