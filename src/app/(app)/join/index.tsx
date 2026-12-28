import { useRouter } from 'expo-router';
import { useState } from 'react';

import { inviteTokenFrom } from '@/lib/groups';
import { Button, Field, Screen, Text } from '@/ui';

/** For an invite link that didn't open the app by itself. */
export default function PasteInviteScreen() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    const token = inviteTokenFrom(text);
    if (token) router.replace({ pathname: '/join/[token]', params: { token } });
    else setError("That doesn't look like a Flakey invite. Copy the whole message or link and paste it here.");
  };
  return (
    <Screen>
      <Text muted>Copy the invite you were sent and paste it here.</Text>
      <Field
        label="Invite link"
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(null);
        }}
        placeholder="https://flakey.app/join/…"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        returnKeyType="go"
        onSubmitEditing={go}
        error={error}
      />
      <Button title="Continue" onPress={go} disabled={!text.trim()} />
    </Screen>
  );
}
