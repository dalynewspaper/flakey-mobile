import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Linking, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { sortUpcoming, useEvents, useProfile, type UpcomingEvent } from '@/features/data';
import { useHandled } from '@/features/handled';
import { BirthdayRequestsCard } from '@/features/birthday-requests';
import { MomentCard } from '@/features/moment-card';
import { PinnedPeople } from '@/features/pinned-people';
import { UpcomingRow } from '@/features/upcoming-row';
import { useTheme } from '@/hooks/use-theme';
import { toReminderEvents } from '@/features/reminders';
import { haptics } from '@/lib/haptics';
import { syncLocalReminders } from '@/lib/localReminders';
import { getPushStatus, registerForPush, type PushStatus } from '@/lib/push';
import { useAuth } from '@/providers/auth';
import { Button, Card, Em, Divider, EmptyState, ErrorNotice, Loading, SectionLabel, Text } from '@/ui';
import { TabScreen } from '@/ui/tab-screen';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function TodayScreen() {
  const router = useRouter();
  const t = useTheme();
  const { user } = useAuth();
  const profile = useProfile();
  const events = useEvents();
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const handled = useHandled();
  const [lastTriage, setLastTriage] = useState<{ event: UpcomingEvent; text: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(undoTimer.current ?? undefined), []);

  useFocusEffect(
    useCallback(() => {
      getPushStatus().then(setPushStatus);
    }, []),
  );

  if (events.isPending) return <Loading />;

  // Dates you've marked done or snoozed on Today step aside until they're due again.
  const upcoming = sortUpcoming(events.data, 30).filter((e) => !handled.isHidden(e));
  const moments = upcoming.filter((e) => e.daysUntil <= 1);

  const triage = (e: UpcomingEvent, kind: 'done' | 'snooze') => {
    if (kind === 'done') {
      handled.markDone(e);
      haptics.success();
    } else handled.snooze(e);
    clearTimeout(undoTimer.current ?? undefined);
    setLastTriage({ event: e, text: kind === 'done' ? `${e.title}: done.` : `${e.title}: back tomorrow.` });
    undoTimer.current = setTimeout(() => setLastTriage(null), 6000);
    AccessibilityInfo.announceForAccessibility(kind === 'done' ? `${e.title} marked done` : `${e.title} snoozed until tomorrow`);
  };
  const firstName = profile.data?.name?.split(' ')[0];
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  const enableReminders = async () => {
    if (!user) return;
    try {
      const status = await registerForPush(user.id, { prompt: true });
      setPushStatus(status);
      if (status === 'granted') await syncLocalReminders(toReminderEvents(events.data));
      if (status === 'denied') {
        Alert.alert('Notifications are off', 'Turn them on for Flakey in your phone settings to get reminders.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open settings', onPress: () => Linking.openSettings() },
        ]);
      }
    } catch (e) {
      Alert.alert("Couldn't turn on reminders", e instanceof Error ? e.message : 'Please try again.');
    }
  };

  return (
    <TabScreen
      eyebrow={today}
      title={
        firstName ? (
          <>
            {greeting()}, <Em>{firstName}</Em>.
          </>
        ) : (
          `${greeting()}.`
        )
      }
      refreshing={events.isRefetching}
      onRefresh={() => events.refetch()}>
      {pushStatus === 'undetermined' ? (
        <Card tone="ink" style={{ gap: Spacing.md }}>
          <Text variant="heading" style={{ color: t.onPrimary }}>
            Never be the flaky friend.
          </Text>
          <Text style={{ color: t.onPrimary, opacity: 0.8 }}>
            Get a reminder on your phone before birthdays and key dates, with time to plan something kind.
          </Text>
          <Button title="Turn on reminders" variant="secondary" onPress={enableReminders} />
        </Card>
      ) : null}

      {moments.map((e) => (
        <MomentCard key={`moment-${e.id}`} event={e} />
      ))}

      <BirthdayRequestsCard />

      <PinnedPeople />

      <View style={{ gap: Spacing.sm }}>
        <SectionLabel>Next 30 days</SectionLabel>
        {lastTriage ? (
          <Card
            tone="surface"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: Spacing.md,
              paddingVertical: Spacing.sm,
            }}>
            <Text variant="caption" style={{ flex: 1, color: t.textStrong }} numberOfLines={2}>
              {lastTriage.text}
            </Text>
            <Button
              title="Undo"
              variant="ghost"
              onPress={() => {
                handled.undo(lastTriage.event);
                setLastTriage(null);
              }}
            />
          </Card>
        ) : null}
        {events.isError ? (
          <ErrorNotice error={events.error} onRetry={() => events.refetch()} />
        ) : upcoming.length === 0 ? (
          <EmptyState
            title="A quiet month"
            body={
              (events.data?.length ?? 0) === 0
                ? 'Add the people who matter and their key dates will show up here.'
                : 'Nothing coming up in the next 30 days.'
            }
            action={
              (events.data?.length ?? 0) === 0 ? (
                <Button title="Import birthdays from contacts" onPress={() => router.push('/import-contacts')} />
              ) : (
                <Button title="Add someone" onPress={() => router.push('/person/new')} />
              )
            }
          />
        ) : (
          <Card style={{ paddingVertical: Spacing.xs }}>
            {upcoming.map((e, i) => (
              <View key={e.id}>
                {i > 0 ? <Divider /> : null}
                <UpcomingRow
                  event={e}
                  messageable
                  triage={{
                    done: () => triage(e, 'done'),
                    snooze: handled.canSnooze(e) ? () => triage(e, 'snooze') : undefined,
                  }}
                />
              </View>
            ))}
          </Card>
        )}
      </View>
    </TabScreen>
  );
}
