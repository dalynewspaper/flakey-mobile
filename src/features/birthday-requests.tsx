import { Alert, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { formatDayMonth, parseDateOnly } from '@/lib/dates';
import { Button, Card, Divider, SectionLabel, Text } from '@/ui';

import { useApproveBirthdayRequest, useBirthdayRequests, useDismissBirthdayRequest, type BirthdayRequest } from './data';

/** Birthdays friends sent back through an ask link. Renders nothing when there are none. */
export function BirthdayRequestsCard() {
  const requests = useBirthdayRequests();
  if (!requests.data || requests.data.length === 0) return null;

  return (
    <View style={{ gap: Spacing.sm }}>
      <SectionLabel>{requests.data.length === 1 ? 'A birthday came in' : `${requests.data.length} birthdays came in`}</SectionLabel>
      <Card style={{ paddingVertical: Spacing.xs }}>
        {requests.data.map((r, i) => (
          <View key={r.id}>
            {i > 0 ? <Divider /> : null}
            <RequestRow request={r} />
          </View>
        ))}
      </Card>
    </View>
  );
}

function RequestRow({ request }: { request: BirthdayRequest }) {
  const approve = useApproveBirthdayRequest();
  const dismiss = useDismissBirthdayRequest();
  const date = parseDateOnly(request.birthday);
  const when = request.year_known ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : formatDayMonth(date);

  const onApprove = () =>
    approve.mutate(request, {
      onSuccess: ({ merged }) =>
        Alert.alert(
          merged ? `${request.name}'s birthday is saved` : `${request.name} is in your circle`,
          merged ? 'Added to their profile, with a yearly reminder.' : 'Added as a friend, with a yearly birthday reminder.',
        ),
      onError: (e) => Alert.alert("Couldn't add it", e instanceof Error ? e.message : 'Please try again.'),
    });

  const onDismiss = () =>
    Alert.alert('Dismiss this birthday?', `${request.name} won't be added.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Dismiss', style: 'destructive', onPress: () => dismiss.mutate(request.id) },
    ]);

  return (
    <View style={{ paddingVertical: Spacing.md, gap: Spacing.sm }}>
      <View style={{ gap: 2 }}>
        <Text variant="label">{request.name}</Text>
        <Text variant="caption" muted>
          Birthday {when}
          {request.notes ? ` · “${request.notes}”` : ''}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <Button title="Add" onPress={onApprove} loading={approve.isPending} style={{ flex: 1, minHeight: 42 }} />
        <Button title="Dismiss" variant="ghost" onPress={onDismiss} disabled={approve.isPending} style={{ minHeight: 42 }} />
      </View>
    </View>
  );
}
