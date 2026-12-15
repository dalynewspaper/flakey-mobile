import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking } from 'react-native';

import { Spacing } from '@/constants/theme';
import { usePeople } from '@/features/data';
import { Results } from '@/features/import-results';
import { scanContacts, type ImportScan } from '@/lib/contactImport';
import { readContactsWithBirthdays } from '@/lib/phoneContacts';
import { Button, Em, Loading, Screen, Text } from '@/ui';

type Phase =
  | { kind: 'intro' }
  | { kind: 'loading' }
  | { kind: 'denied'; canAskAgain: boolean }
  | { kind: 'unavailable' }
  | { kind: 'results'; scan: ImportScan; limited: boolean }
  | { kind: 'done'; added: number };

export default function ImportContactsScreen() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const people = usePeople();
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' });

  const find = async () => {
    setPhase({ kind: 'loading' });
    try {
      const read = await readContactsWithBirthdays();
      if (read.status === 'unavailable') return setPhase({ kind: 'unavailable' });
      if (read.status === 'denied') return setPhase({ kind: 'denied', canAskAgain: read.canAskAgain });
      const existing = people.data ?? (await people.refetch()).data ?? [];
      setPhase({ kind: 'results', scan: scanContacts(read.contacts, existing), limited: read.limited });
    } catch (e) {
      setPhase({ kind: 'intro' });
      Alert.alert("Couldn't read your contacts", e instanceof Error ? e.message : 'Please try again.');
    }
  };

  if (phase.kind === 'loading') return <Loading />;
  if (phase.kind === 'results') return <Results scan={phase.scan} limited={phase.limited} onDone={(added) => setPhase({ kind: 'done', added })} />;

  return (
    <Screen contentContainerStyle={{ gap: Spacing.xl, paddingTop: Spacing.xl }}>
      {phase.kind === 'intro' ? (
        <>
          <Text variant="hero">
            Bring your <Em>birthdays</Em> in.
          </Text>
          <Text muted>
            Flakey looks for birthdays saved in your phone&apos;s contacts. It reads only names and birthdays, and nothing is
            added until you choose who.
          </Text>
          <Button title="Find birthdays" onPress={find} />
        </>
      ) : null}

      {phase.kind === 'denied' ? (
        <>
          <Text variant="title">Contacts are switched off</Text>
          <Text muted>
            To find birthdays, Flakey needs permission to read your contacts. You can turn it on in your phone&apos;s settings.
          </Text>
          {phase.canAskAgain ? (
            <Button title="Try again" onPress={find} />
          ) : (
            <Button title="Open phone settings" onPress={() => Linking.openSettings()} />
          )}
        </>
      ) : null}

      {phase.kind === 'unavailable' ? (
        <>
          <Text variant="title">Only on your phone</Text>
          <Text muted>Importing from contacts works in the Flakey app on iPhone and Android.</Text>
          <Button title="Close" variant="secondary" onPress={() => router.back()} />
        </>
      ) : null}

      {phase.kind === 'done' ? (
        <>
          <Text variant="hero">
            {phase.added} {phase.added === 1 ? 'birthday' : 'birthdays'} <Em>added.</Em>
          </Text>
          <Text muted>
            Each one has a yearly reminder. Everyone came in as a friend; open someone to change who they are to you or add
            more dates.
          </Text>
          <Button
            title={from === 'welcome' ? 'Continue' : 'See my people'}
            onPress={() => (from === 'welcome' ? router.back() : router.dismissTo('/people'))}
          />
        </>
      ) : null}
    </Screen>
  );
}
