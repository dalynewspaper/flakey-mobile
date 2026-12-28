import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useMyPhone, usePhoneLinkReady, useRemovePhone, useStartPhoneLink } from '@/features/phone-link';
import { haptics } from '@/lib/haptics';
import { formatPhone } from '@/lib/phone';
import { Button, Card, ErrorNotice, Loading, Screen, Text } from '@/ui';

/** Confirm your own number by sending Flakey a WhatsApp message from it. */
export default function PhoneScreen() {
  // The confirmation that was there when we opened WhatsApp; anything newer is the answer.
  const [waitingSince, setWaitingSince] = useState<{ before: string | null } | null>(null);
  const [slow, setSlow] = useState(false);
  const phone = useMyPhone(!!waitingSince);
  const ready = usePhoneLinkReady();
  const start = useStartPhoneLink();
  const remove = useRemovePhone();

  const verifiedAt = phone.data?.verified_at ?? null;
  const waiting = !!waitingSince && verifiedAt === waitingSince.before;
  const justConfirmed = !!waitingSince && !!verifiedAt && !waiting;

  useEffect(() => {
    if (justConfirmed) haptics.success();
  }, [justConfirmed]);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), 45_000);
    return () => clearTimeout(timer);
  }, [waiting]);

  if (phone.isPending) return <Loading />;
  if (phone.isError && !phone.data) {
    return (
      <Screen>
        <ErrorNotice error={new Error('Check your connection and try again.')} onRetry={() => phone.refetch()} />
      </Screen>
    );
  }

  const begin = () => {
    setSlow(false);
    start.mutate(undefined, {
      onSuccess: () => setWaitingSince({ before: verifiedAt }),
      onError: (e) => Alert.alert("Couldn't open WhatsApp", e.message),
    });
  };
  const confirmRemove = () =>
    Alert.alert('Remove your number?', "People who invite you by number won't reach you here. You stay in your groups.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          remove.mutate(undefined, {
            onSuccess: () => setWaitingSince(null),
            onError: () => Alert.alert("Couldn't remove it", 'Check your connection and try again.'),
          }),
      },
    ]);

  if (waiting) {
    return (
      <Screen>
        <Card style={{ gap: Spacing.sm }}>
          <Text variant="heading">Press send in WhatsApp</Text>
          <Text muted>Then come back here. This page updates by itself when your message arrives.</Text>
        </Card>
        {slow ? (
          <Text muted>
            Still waiting. Check that the message was sent. If you use a WhatsApp username, WhatsApp may keep your number private, so it
            can&apos;t be confirmed this way. You can still join any group with its link.
          </Text>
        ) : null}
        <Button title="Open WhatsApp again" variant="secondary" onPress={begin} loading={start.isPending} />
        <Button title="Cancel" variant="ghost" onPress={() => setWaitingSince(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      {phone.data ? (
        <View style={{ gap: Spacing.sm }}>
          <Text variant="title">{formatPhone(phone.data.phone_e164)}</Text>
          <Text muted>
            {justConfirmed ? 'Your number is confirmed. ' : ''}Invites sent to this number show up in Flakey, and people in your groups who
            already saved it won&apos;t see you twice.
          </Text>
        </View>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          <Text variant="title">Confirm your number</Text>
          <Text muted>
            Friends and family can then add you to a group by number, and you choose whether to join. Send us one WhatsApp message to show
            the number is yours.
          </Text>
        </View>
      )}
      <Card tone="surface">
        <Text variant="caption" muted>
          We never show your number to anyone. Someone in a group with you who already saved it will see that it&apos;s you.
        </Text>
      </Card>
      {ready ? (
        <Button
          title={phone.data ? 'Change number' : 'Confirm on WhatsApp'}
          variant={phone.data ? 'secondary' : 'primary'}
          onPress={begin}
          loading={start.isPending}
        />
      ) : (
        <Text muted>Confirming a number isn&apos;t available right now.</Text>
      )}
      {phone.data ? <Button title="Remove number" variant="danger" onPress={confirmRemove} loading={remove.isPending} /> : null}
    </Screen>
  );
}
