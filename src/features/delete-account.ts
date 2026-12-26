import AsyncStorage from '@react-native-async-storage/async-storage';
import { FunctionsHttpError } from '@supabase/supabase-js';

import { clearLocalReminders } from '@/lib/localReminders';
import { supabase } from '@/lib/supabase';
import { updateWidgets } from '@/widgets';

import { stopAccountSync } from './account-sync';

/**
 * Deletes the account and everything in it on the server, then clears this
 * phone. Throws, leaving the phone as it was, if the server didn't confirm.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke<{ success?: boolean; error?: string }>('delete-account', {
    body: { confirm: 'DELETE' },
  });
  if (error) {
    const detail =
      error instanceof FunctionsHttpError
        ? await (error.context as Response)
            .json()
            .then((b: { error?: string }) => b.error)
            .catch(() => undefined)
        : undefined;
    throw new Error(detail ?? 'Check your connection and try again. Your account has not been fully deleted.');
  }
  if (!data?.success) throw new Error(data?.error ?? 'Your account has not been fully deleted. Please try again.');

  // The account is gone, so finish tidying up even if one step fails.
  stopAccountSync(userId);
  await clearLocalReminders().catch(() => undefined);
  updateWidgets([]);
  await AsyncStorage.getAllKeys()
    .then((keys) => AsyncStorage.multiRemove(keys.filter((k) => k.startsWith('flakey.'))))
    .catch(() => undefined);
  await supabase.auth.signOut({ scope: 'local' });
}
