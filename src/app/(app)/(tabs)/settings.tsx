import * as Application from 'expo-application';
import { useFocusEffect, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Alert, Linking, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useEvents, useHolidayCountry, useProfile, useSetHolidayCountry } from '@/features/data';
import { deleteAccount } from '@/features/delete-account';
import { useMyPhone, usePhoneLinkReady } from '@/features/phone-link';
import { toReminderEvents } from '@/features/reminders';
import { REMINDER_HOUR, syncLocalReminders } from '@/lib/localReminders';
import { formatPhone } from '@/lib/phone';
import { getPushStatus, registerForPush, type PushStatus } from '@/lib/push';
import { useAuth } from '@/providers/auth';
import { HOLIDAY_COUNTRIES, type HolidayCountry } from '@/lib/holidays';
import { Button, Card, Chip, ChipRow, Divider, Row, SectionLabel, Text } from '@/ui';
import { TabScreen } from '@/ui/tab-screen';

const WEB_APP = 'https://flakey.app';

const PUSH_COPY: Record<PushStatus, string> = {
  granted: 'On',
  denied: 'Off. Turn on in phone settings',
  undetermined: 'Not set up yet',
  unsupported: 'Not available here',
};

export default function SettingsScreen() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const profile = useProfile();
  const phone = useMyPhone();
  const canConfirm = usePhoneLinkReady();
  const events = useEvents();
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { country } = useHolidayCountry();
  const setCountry = useSetHolidayCountry();
  const [choosingCountry, setChoosingCountry] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getPushStatus().then(setPushStatus);
    }, []),
  );

  const onPush = async () => {
    if (!user) return;
    if (pushStatus === 'denied') {
      Linking.openSettings();
      return;
    }
    setBusy(true);
    try {
      const status = await registerForPush(user.id, { prompt: true });
      setPushStatus(status);
      if (status === 'granted') await syncLocalReminders(toReminderEvents(events.data));
    } catch (e) {
      Alert.alert("Couldn't turn on reminders", e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'This phone will stop getting reminders until you sign in again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
    ]);

  const runDelete = async () => {
    if (!user) return;
    setDeleting(true);
    try {
      await deleteAccount(user.id);
    } catch (e) {
      Alert.alert("Couldn't delete your account", e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const chooseCountry = (next: HolidayCountry) =>
    setCountry.mutate(next, {
      onSuccess: () => setChoosingCountry(false),
      onError: () => Alert.alert("Couldn't change the country", 'Check your connection and try again.'),
    });

  // Two steps on purpose: nothing can bring the account back.
  const confirmDelete = () =>
    Alert.alert(
      'Delete your account?',
      'This removes your people, key dates, photos and reminders from Flakey, on this phone and on flakey.app. You also leave your groups, with anyone you added to them. Your phone contacts are not touched.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Delete for good?', 'This cannot be undone.', [
              { text: 'Keep my account', style: 'cancel' },
              { text: 'Delete account', style: 'destructive', onPress: runDelete },
            ]),
        },
      ],
    );

  return (
    <TabScreen title="Settings">
      <View style={{ gap: Spacing.sm }}>
        <SectionLabel>Account</SectionLabel>
        <Card style={{ paddingVertical: Spacing.xs }}>
          <Row title={profile.data?.name || 'Your account'} subtitle={user?.email ?? undefined} />
          {phone.data || canConfirm ? (
            <>
              <Divider />
              <Row
                title="Your number"
                subtitle={phone.data ? formatPhone(phone.data.phone_e164) : 'Confirm it so people can add you to groups'}
                onPress={() => router.push('/phone')}
              />
            </>
          ) : null}
        </Card>
      </View>

      <View style={{ gap: Spacing.sm }}>
        <SectionLabel>Reminders</SectionLabel>
        <Card style={{ gap: Spacing.md }}>
          <View style={{ gap: Spacing.xs }}>
            <Text variant="label">Reminders on this phone</Text>
            <Text muted>{pushStatus ? PUSH_COPY[pushStatus] : ' '}</Text>
          </View>
          {pushStatus === 'undetermined' || pushStatus === 'denied' ? (
            <Button
              title={pushStatus === 'denied' ? 'Open phone settings' : 'Turn on reminders'}
              variant="secondary"
              onPress={onPush}
              loading={busy}
            />
          ) : null}
          <Text variant="caption" muted>
            At {REMINDER_HOUR}am. Partners, parents, siblings and children: 30, 10, 3 and 1 days before, and on the day. Everyone else: the
            day before and on the day. Plus a Sunday-evening look at the week ahead. Works offline.
          </Text>
          <Divider />
          <Text variant="caption" muted>
            Email and WhatsApp reminders are managed on flakey.app.
          </Text>
          <Button title="Reminder settings on the web" variant="ghost" onPress={() => WebBrowser.openBrowserAsync(`${WEB_APP}/settings`)} />
        </Card>
      </View>

      <View style={{ gap: Spacing.sm }}>
        <SectionLabel>Mother&apos;s and Father&apos;s Day</SectionLabel>
        <Card style={{ paddingVertical: Spacing.xs }}>
          <Row
            title={HOLIDAY_COUNTRIES[country].name}
            subtitle="These days differ between countries"
            expanded={choosingCountry}
            onPress={() => setChoosingCountry(!choosingCountry)}
            trailing={
              <Text variant="caption" muted>
                {choosingCountry ? 'Close' : 'Change'}
              </Text>
            }
          />
          {choosingCountry ? (
            <View style={{ paddingBottom: Spacing.md }}>
              <ChipRow>
                {(Object.keys(HOLIDAY_COUNTRIES) as HolidayCountry[]).map((code) => (
                  <Chip
                    key={code}
                    label={HOLIDAY_COUNTRIES[code].name}
                    selected={code === country}
                    onPress={setCountry.isPending ? undefined : () => chooseCountry(code)}
                  />
                ))}
              </ChipRow>
            </View>
          ) : null}
        </Card>
      </View>

      <View style={{ gap: Spacing.sm }}>
        <SectionLabel>About</SectionLabel>
        <Card style={{ paddingVertical: Spacing.xs }}>
          <Row title="Privacy" onPress={() => WebBrowser.openBrowserAsync(`${WEB_APP}/privacy`)} />
          <Divider />
          <Row title="Terms" onPress={() => WebBrowser.openBrowserAsync(`${WEB_APP}/terms`)} />
        </Card>
      </View>

      <Button title="Sign out" variant="secondary" onPress={confirmSignOut} disabled={deleting} />
      <Button title="Delete account" variant="danger" onPress={confirmDelete} loading={deleting} />
      <Text variant="caption" muted style={{ textAlign: 'center' }}>
        Flakey {Application.nativeApplicationVersion ?? ''}
      </Text>
    </TabScreen>
  );
}
