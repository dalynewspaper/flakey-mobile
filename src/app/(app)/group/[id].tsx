import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, RefreshControl, Share, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useGroup, useGroupAction, useGroupLinks, type Group, type GroupDate, type GroupMember } from '@/features/groups';
import { sendMessage } from '@/features/messaging';
import { useTheme } from '@/hooks/use-theme';
import { EVENT_TYPE_META, formatDayMonth, getNextOccurrence, parseDateOnly } from '@/lib/dates';
import { groupError, groupKindLabel, inviteMessage, peopleCount } from '@/lib/groups';
import { haptics } from '@/lib/haptics';
import { getPersonFullName } from '@/lib/people';
import { useAuth } from '@/providers/auth';
import { AddButton, Avatar, Button, Card, Divider, EmptyState, ErrorNotice, Loading, Row, Screen, SectionLabel, Text } from '@/ui';

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const group = useGroup(id);

  if (group.isPending) return <Loading />;
  if (!group.data) {
    return (
      <Screen>
        {group.isError ? (
          <ErrorNotice error={new Error('Check your connection and try again.')} onRetry={() => group.refetch()} />
        ) : (
          <EmptyState
            title="You're not in this group"
            body="You may have left, or it was closed."
            action={<Button title="Back to People" variant="secondary" onPress={() => router.dismissTo('/people')} />}
          />
        )}
      </Screen>
    );
  }
  return <GroupView group={group.data} refreshing={group.isRefetching} refetch={() => group.refetch()} />;
}

export function GroupView({ group, refreshing, refetch }: { group: Group; refreshing: boolean; refetch: () => void }) {
  const router = useRouter();
  const t = useTheme();
  const userId = useAuth().user?.id;
  const links = useGroupLinks();
  const action = useGroupAction();
  const me = group.members.find((m) => m.user_id === userId);
  const isOwner = !!me?.is_owner;
  const invite = inviteMessage(group.name, group.invite_token);

  const run = (a: Parameters<typeof action.mutate>[0], failed: string, after?: () => void) =>
    action.mutate(a, { onSuccess: () => after?.(), onError: (e) => Alert.alert(failed, groupError(e)) });

  // You first, then by name.
  const members = [...group.members].sort(
    (a, b) => Number(b.user_id === userId) - Number(a.user_id === userId) || getPersonFullName(a).localeCompare(getPersonFullName(b)),
  );
  const dates = group.dates.map((d) => ({ date: d, next: getNextOccurrence(d) })).sort((a, b) => a.next.getTime() - b.next.getTime());

  const confirm = (title: string, message: string, label: string, onPress: () => void) => {
    haptics.warning();
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: label, style: 'destructive', onPress },
    ]);
  };

  const memberOptions = (m: GroupMember) => {
    const name = m.first_name;
    const inPeople = !!links.data?.get(m.id);
    const canRemove = isOwner || (!m.user_id && m.added_by === userId);
    Alert.alert(getPersonFullName(m), undefined, [
      ...(m.source_person_id && m.added_by === userId
        ? []
        : [
            inPeople
              ? {
                  text: 'I already have them saved',
                  onPress: () => router.push({ pathname: '/group/pick-person', params: { groupId: group.id, memberId: m.id } }),
                }
              : { text: 'Add to my people', onPress: () => run({ type: 'linkMember', memberId: m.id }, `Couldn't add ${name}`) },
          ]),
      ...(canRemove
        ? [
            {
              text: 'Remove from group',
              style: 'destructive' as const,
              onPress: () =>
                confirm(
                  `Remove ${name}?`,
                  m.user_id
                    ? `Their birthday, and anyone they added, will leave the group and everyone's lists. The invite link changes too, so they can't use it to come back.`
                    : `Their birthday will leave the group and everyone else's lists.`,
                  'Remove',
                  () => run({ type: 'removeMember', memberId: m.id }, `Couldn't remove ${name}`),
                ),
            },
          ]
        : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  const openMember = (m: GroupMember) => {
    if (m.user_id === userId) return router.push({ pathname: '/group/me', params: { groupId: group.id } });
    const personId = links.data?.get(m.id);
    if (personId) router.push({ pathname: '/person/[id]', params: { id: personId } });
    else memberOptions(m);
  };

  const dateOptions = (d: GroupDate) => {
    const mine = d.created_by === userId;
    if (!mine && !isOwner) return;
    Alert.alert(d.title, undefined, [
      ...(mine
        ? [{ text: 'Edit', onPress: () => router.push({ pathname: '/group/date', params: { groupId: group.id, dateId: d.id } }) }]
        : []),
      {
        text: 'Delete for everyone',
        style: 'destructive' as const,
        onPress: () => run({ type: 'deleteDate', dateId: d.id }, "Couldn't delete it"),
      },
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  const leave = () =>
    confirm(
      `Leave ${group.name}?`,
      "Your birthday, and anyone you added, will be removed from the group. The group's dates will leave your Flakey. People you have added notes, a number or photos to will stay, without their birthday.",
      'Leave',
      () => run({ type: 'leave', groupId: group.id }, "Couldn't leave", () => router.dismissTo('/people')),
    );

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={t.textMuted} />}>
      <View style={{ gap: Spacing.xs }}>
        <Text variant="eyebrow" muted>
          {groupKindLabel(group.kind)} · {peopleCount(group.members.length)}
        </Text>
        <Text variant="hero" accessibilityRole="header">
          {group.name}
        </Text>
      </View>

      <Card tone="surface" style={{ gap: Spacing.md }}>
        <Text muted>
          Send the link to the people you want in. Each person confirms their own birthday, and everyone gets the reminders.
        </Text>
        <Button
          title="Invite people you've saved"
          variant="accent"
          onPress={() => router.push({ pathname: '/group/invite', params: { groupId: group.id } })}
        />
        <Button title="Send the link on WhatsApp" variant="secondary" onPress={() => sendMessage(invite)} />
        <Button title="Share another way" variant="ghost" onPress={() => Share.share({ message: invite }).catch(() => undefined)} />
      </Card>

      <View style={{ gap: Spacing.sm }}>
        <SectionLabel>People</SectionLabel>
        <Card style={{ paddingVertical: Spacing.xs }}>
          {members.map((m, i) => {
            const isMe = m.user_id === userId;
            const subtitle = [
              m.birthday ? formatDayMonth(parseDateOnly(m.birthday)) : 'No birthday',
              isMe ? 'You' : null,
              m.is_owner ? 'Started the group' : null,
              !isMe && links.data && !links.data.get(m.id) ? 'Not in your people' : null,
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <View key={m.id}>
                {i > 0 ? <Divider /> : null}
                <Row
                  leading={<Avatar person={{ first_name: m.first_name, avatar_url: m.photo_url }} />}
                  title={getPersonFullName(m)}
                  subtitle={subtitle}
                  onPress={() => openMember(m)}
                  action={
                    isMe ? <Hint label="Edit" /> : <MoreButton label={`Options for ${m.first_name}`} onPress={() => memberOptions(m)} />
                  }
                />
              </View>
            );
          })}
        </Card>
        <Button
          title="Add someone without Flakey"
          variant="secondary"
          onPress={() => router.push({ pathname: '/group/pick-person', params: { groupId: group.id } })}
        />
      </View>

      <View style={{ gap: Spacing.sm }}>
        <SectionLabel
          action={
            <AddButton label="Add a group date" onPress={() => router.push({ pathname: '/group/date', params: { groupId: group.id } })} />
          }>
          Shared dates
        </SectionLabel>
        {dates.length === 0 ? (
          <Text muted>Add an anniversary or a get-together, and everyone here is reminded.</Text>
        ) : (
          <Card style={{ paddingVertical: Spacing.xs }}>
            {dates.map(({ date: d, next }, i) => {
              const about = group.members.find((m) => m.id === d.member_id);
              return (
                <View key={d.id}>
                  {i > 0 ? <Divider /> : null}
                  <Row
                    leading={<Text style={{ fontSize: 24, lineHeight: 30 }}>{EVENT_TYPE_META[d.event_type].emoji}</Text>}
                    title={d.title}
                    subtitle={[formatDayMonth(next), about ? about.first_name : null].filter(Boolean).join(' · ')}
                    onPress={d.created_by === userId || isOwner ? () => dateOptions(d) : undefined}
                  />
                </View>
              );
            })}
          </Card>
        )}
      </View>

      <View style={{ gap: Spacing.sm }}>
        {isOwner ? (
          <>
            <Button
              title="Rename group"
              variant="secondary"
              onPress={() => router.push({ pathname: '/group/edit', params: { id: group.id } })}
            />
            <Button
              title="Make a new invite link"
              variant="secondary"
              onPress={() =>
                confirm(
                  'Make a new link?',
                  'The link you shared before will stop working. People already in the group stay.',
                  'Make new link',
                  () => run({ type: 'resetInvite', groupId: group.id }, "Couldn't change the link"),
                )
              }
            />
          </>
        ) : null}
        <Button title="Leave group" variant="danger" onPress={leave} disabled={action.isPending} />
        {isOwner ? (
          <Button
            title="Delete group"
            variant="danger"
            disabled={action.isPending}
            onPress={() =>
              confirm(
                `Delete ${group.name}?`,
                "It closes for everyone, and its birthdays and dates leave everyone's Flakey. This cannot be undone.",
                'Delete',
                () => run({ type: 'delete', groupId: group.id }, "Couldn't delete it", () => router.dismissTo('/people')),
              )
            }
          />
        ) : null}
      </View>
    </Screen>
  );
}

function Hint({ label }: { label: string }) {
  return (
    <Text variant="caption" muted>
      {label}
    </Text>
  );
}

function MoreButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10} style={{ padding: Spacing.sm }}>
      <Text variant="label" muted>
        •••
      </Text>
    </Pressable>
  );
}
