import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Linking, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { sortUpcoming, useEvents, useProfile, type UpcomingEvent } from '@/features/data';
import { useHandled } from '@/features/handled';
import { BirthdayRequestsCard } from '@/features/birthday-requests';
import { GroupInvites, useMyInvites } from '@/features/group-invites';
import { MomentCard, SharedMomentCard } from '@/features/moment-card';
import { OccasionBanner } from '@/features/occasion-banner';
import { PinnedPeople } from '@/features/pinned-people';
import { SharedDayRow, UpcomingRow } from '@/features/upcoming-row';
import { useTheme } from '@/hooks/use-theme';
import { toReminderEvents } from '@/features/reminders';
import { EVENT_TYPE_META } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { syncLocalReminders } from '@/lib/localReminders';
import { getPushStatus, registerForPush, type PushStatus } from '@/lib/push';
import { getPersonDisplayName } from '@/lib/people';
import { groupSharedDays, groupTitle, pickBanner } from '@/lib/sharedDays';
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
  const invites = useMyInvites();
  const [lastTriage, setLastTriage] = useState<{ events: UpcomingEvent[]; text: string } | null>(null);
  // Undo is offered for six seconds after each swipe.
  useEffect(() => {
    if (!lastTriage) return;
    const timer = setTimeout(() => setLastTriage(null), 6000);
    return () => clearTimeout(timer);
  }, [lastTriage]);

  useFocusEffect(
    useCallback(() => {
      getPushStatus().then(setPushStatus);
    }, []),
  );

  if (events.isPending) return <Loading />;

  // Dates you've marked done or snoozed on Today step aside until they're due again.
  const upcoming = sortUpcoming(events.data, 30).filter((e) => !handled.isHidden(e));
  // Christmas for five people is one card and one row, not five.
  const groups = groupSharedDays(upcoming, { birthdays: true });
  // The next big day for several people gets a banner, and leaves the list.
  const banner = pickBanner(groups);
  const rows = groups.filter((g) => g !== banner);
  const moments = groups.filter((g) => g.events[0].daysUntil <= 1);

  const triage = (dates: UpcomingEvent[], kind: 'done' | 'snooze') => {
    const names = dates.flatMap((e) => (e.person ? [getPersonDisplayName(e.person)] : []));
    const title = groupTitle(dates, names, EVENT_TYPE_META[dates[0].event_type].label);
    if (kind === 'done') {
      handled.markDone(dates);
      haptics.success();
    } else handled.snooze(dates);
    setLastTriage({ events: dates, text: kind === 'done' ? `${title}: done.` : `${title}: back tomorrow.` });
    AccessibilityInfo.announceForAccessibility(kind === 'done' ? `${title} marked done` : `${title} snoozed until tomorrow`);
  };
  const triageFor = (dates: UpcomingEvent[]) => ({
    done: () => triage(dates, 'done'),
    snooze: handled.canSnooze(dates[0]) ? () => triage(dates, 'snooze') : undefined,
  });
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
      onRefresh={() => {
        events.refetch();
        invites.refetch();
      }}>
      {pushStatus === 'undetermined' ? (
        <Card tone="ink" style={{ gap: Spacing.md }}>
          <Text variant="heading" style={{ color: t.onPrimary }}>
            Never be the flakey friend.
          </Text>
          <Text style={{ color: t.onPrimary, opacity: 0.8 }}>
            Get a reminder on your phone before birthdays and key dates, with time to plan something kind.
          </Text>
          <Button title="Turn on reminders" variant="secondary" onPress={enableReminders} />
        </Card>
      ) : null}

      {moments.map((g) =>
        g.events.length > 1 ? (
          <SharedMomentCard key={`moment-${g.key}`} events={g.events} />
        ) : (
          <MomentCard key={`moment-${g.key}`} event={g.events[0]} />
        ),
      )}

      {banner ? (
        <OccasionBanner
          key={`banner-${banner.key}`}
          events={banner.events}
          triage={triageFor(banner.events)}
          triageOne={(e) => triageFor([e])}
        />
      ) : null}

      <GroupInvites />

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
                handled.undo(lastTriage.events);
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
        ) : rows.length === 0 ? (
          <Text muted>Nothing else in the next 30 days.</Text>
        ) : (
          <Card style={{ paddingVertical: Spacing.xs }}>
            {rows.map(({ key, events: dates }, i) => {
              const actions = triageFor(dates);
              return (
                <View key={key}>
                  {i > 0 ? <Divider /> : null}
                  {dates.length > 1 ? (
                    <SharedDayRow events={dates} triage={actions} triageOne={(e) => triageFor([e])} />
                  ) : (
                    <UpcomingRow event={dates[0]} messageable triage={actions} />
                  )}
                </View>
              );
            })}
          </Card>
        )}
      </View>
    </TabScreen>
  );
}
