import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAccountSync } from '@/features/account-sync';
import { useSaveDetectedCountry } from '@/features/data';
import { useHomeScreenActions } from '@/features/home-actions';
import { useResumeJoin } from '@/features/pending-join';
import { useReminderTapRouting } from '@/features/reminder-taps';
import { useOnboardingGate } from '@/features/onboarding';
import { useLocalReminderSync } from '@/features/reminders';
import { registerForPush } from '@/lib/push';
import { useAuth } from '@/providers/auth';

export const unstable_settings = { anchor: '(tabs)' };

const NATIVE_ZOOM = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 18;

export default function AppLayout() {
  const t = useTheme();
  const { user } = useAuth();
  useAccountSync();
  useSaveDetectedCountry();
  useLocalReminderSync();
  useReminderTapRouting();
  useHomeScreenActions();
  useOnboardingGate(user?.id);
  useResumeJoin();

  // With server push on, refresh this device's token on launch (no-op otherwise).
  useEffect(() => {
    if (user) registerForPush(user.id, { prompt: false }).catch(() => undefined);
  }, [user]);

  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: t.background },
        headerTintColor: t.textStrong,
        headerTitleStyle: { fontFamily: Fonts.display, fontSize: 22 },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: t.background },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
      <Stack.Screen name="person/[id]" options={{ title: '' }} />
      {/* iOS 18 zooms in from the thumbnail; elsewhere it fades in over the page so swipe-down reveals it. */}
      <Stack.Screen
        name="person/photos"
        options={
          NATIVE_ZOOM
            ? { headerShown: false, contentStyle: { backgroundColor: '#000' } }
            : { headerShown: false, presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }
        }
      />
      <Stack.Screen name="person/new" options={{ presentation: 'modal', title: 'Add someone' }} />
      <Stack.Screen name="person/edit" options={{ presentation: 'modal', title: 'Edit' }} />
      <Stack.Screen name="person/connect" options={{ presentation: 'modal', title: 'Family and partner' }} />
      <Stack.Screen name="date/edit" options={{ presentation: 'modal', title: 'Key date' }} />
      <Stack.Screen name="message" options={{ presentation: 'modal', title: 'Message' }} />
      <Stack.Screen name="group/[id]" options={{ title: '' }} />
      <Stack.Screen name="group/edit" options={{ presentation: 'modal', title: 'Start a group' }} />
      <Stack.Screen name="group/me" options={{ presentation: 'modal', title: 'What you share' }} />
      <Stack.Screen name="group/date" options={{ presentation: 'modal', title: 'Group date' }} />
      <Stack.Screen name="group/pick-person" options={{ presentation: 'modal', title: 'Choose someone' }} />
      <Stack.Screen name="group/invite" options={{ presentation: 'modal', title: 'Invite people' }} />
      <Stack.Screen name="phone" options={{ presentation: 'modal', title: 'Your number' }} />
      <Stack.Screen name="join/index" options={{ presentation: 'modal', title: 'Join a group' }} />
      <Stack.Screen name="join/[token]" options={{ presentation: 'modal', title: 'Join a group' }} />
      <Stack.Screen name="import-contacts" options={{ presentation: 'modal', title: 'Import birthdays' }} />
    </Stack>
  );
}
