import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useDeviceValue, writeDeviceValue } from '@/lib/device-store';
import { inviteTokenFrom } from '@/lib/groups';

const KEY = 'flakey.pendingJoin';

/** An invite opened while signed out waits here until the person has signed in. */
export function usePendingJoin(): string | null {
  return useDeviceValue<string | null>(KEY, null)[0];
}

export function clearPendingJoin() {
  writeDeviceValue<string | null>(KEY, null);
}

export function useKeepInvite(signedOut: boolean) {
  const url = Linking.useLinkingURL();
  useEffect(() => {
    const token = signedOut ? inviteTokenFrom(url) : null;
    if (token) writeDeviceValue(KEY, token);
  }, [url, signedOut]);
}

/** Once signed in, carries on to the invite. The join screen clears it. */
export function useResumeJoin() {
  const router = useRouter();
  const token = usePendingJoin();
  useEffect(() => {
    if (token) router.push({ pathname: '/join/[token]', params: { token } });
  }, [token, router]);
}
