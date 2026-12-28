import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { usePeople } from './data';
import { usePendingJoin } from './pending-join';

const key = (userId: string) => `flakey.onboarded.${userId}`;

export async function markOnboarded(userId: string) {
  await AsyncStorage.setItem(key(userId), '1');
}

/**
 * Sends brand-new users (nobody in their list, never onboarded on this phone)
 * to the welcome flow once. People who already use Flakey on the web skip it.
 */
export function useOnboardingGate(userId: string | undefined) {
  const router = useRouter();
  const people = usePeople();
  const count = people.data?.length;
  // Someone arriving through a group invite joins first.
  const invited = usePendingJoin() !== null;
  const joining = usePathname().startsWith('/join/') || invited;

  useEffect(() => {
    if (!userId || count === undefined || joining) return;
    let cancelled = false;
    AsyncStorage.getItem(key(userId))
      .then((done) => {
        if (cancelled || done) return;
        if (count > 0) return markOnboarded(userId);
        router.replace('/welcome');
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId, count, joining, router]);
}
