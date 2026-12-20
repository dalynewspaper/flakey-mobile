import { Alert } from 'react-native';

import { askBirthdayMessage, birthdayRequestLink } from '@/lib/messages';
import { Button } from '@/ui';

import { useBirthdayRequestToken } from './data';
import { sendMessage } from './messaging';

/**
 * "Ask Sarah for her birthday": shares a link to flakey.app where they enter
 * it, and it comes back to this account (shown in BirthdayRequestsCard).
 * Uses the same private token and page as the web app.
 */
export function AskBirthdayButton({
  name,
  phone,
  variant = 'secondary',
}: {
  name: string;
  phone?: string | null;
  variant?: 'primary' | 'secondary';
}) {
  const token = useBirthdayRequestToken();
  const ask = () => {
    if (!token.data) {
      Alert.alert('One moment', "Your private link isn't ready yet. Try again in a second.");
      token.refetch();
      return;
    }
    sendMessage(askBirthdayMessage(name, birthdayRequestLink(name, token.data)), phone);
  };
  return <Button title={`Ask ${name} for their birthday`} variant={variant} onPress={ask} />;
}
