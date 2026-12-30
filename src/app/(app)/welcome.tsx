import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { usePeople, useEvents } from '@/features/data';
import { markOnboarded } from '@/features/onboarding';
import { toReminderEvents } from '@/features/reminders';
import { useTheme } from '@/hooks/use-theme';
import { syncLocalReminders } from '@/lib/localReminders';
import { registerForPush } from '@/lib/push';
import { useAuth } from '@/providers/auth';
import { Button, Em, Text } from '@/ui';

const STEPS = 3;

/** First run: why Flakey, bring birthdays in, allow reminders. About a minute. */
export default function WelcomeScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const people = usePeople();
  const events = useEvents();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const count = people.data?.length ?? 0;

  const finish = async () => {
    if (user) await markOnboarded(user.id);
    router.replace('/');
  };

  const allowReminders = async () => {
    if (!user) return finish();
    setBusy(true);
    try {
      const status = await registerForPush(user.id, { prompt: true });
      if (status === 'granted') await syncLocalReminders(toReminderEvents(events.data));
    } catch {
      // The Today screen offers reminders again if this didn't work.
    } finally {
      setBusy(false);
      finish();
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.lg, paddingHorizontal: Spacing.xl }}>
      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Step ${step + 1} of ${STEPS}`}>
        {Array.from({ length: STEPS }, (_, i) => (
          <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= step ? t.textStrong : t.border }} />
        ))}
      </View>

      <View style={{ flex: 1, justifyContent: 'center', gap: Spacing.lg }}>
        {step === 0 ? (
          <>
            <Text variant="eyebrow" muted>
              Welcome to Flakey
            </Text>
            <Text variant="hero">
              Never be the <Em>flakey</Em> friend again.
            </Text>
            <Text muted>
              Flakey keeps the birthdays and dates that matter, reminds you with time to spare, and drafts the message when
              the day comes.
            </Text>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <Text variant="eyebrow" muted>
              Step 2 · Your people
            </Text>
            <Text variant="hero">
              Start with the birthdays you <Em>already</Em> have.
            </Text>
            <Text muted>
              {count > 0
                ? `${count} ${count === 1 ? 'person is' : 'people are'} in your circle. You can always add more later.`
                : 'Most phones have a few birthdays saved in Contacts. For the rest, you can ask people for theirs.'}
            </Text>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text variant="eyebrow" muted>
              Step 3 · Reminders
            </Text>
            <Text variant="hero">
              A nudge, <Em>before</Em> it&apos;s too late.
            </Text>
            <Text muted>
              Your closest people get reminders weeks ahead; everyone else the day before and on the day, with a message
              ready to send. Plus a short Sunday look at the week ahead.
            </Text>
          </>
        ) : null}
      </View>

      <View style={{ gap: Spacing.sm }}>
        {step === 0 ? <Button title="Get started" onPress={() => setStep(1)} /> : null}

        {step === 1 && count === 0 ? (
          <>
            <Button title="Import birthdays from contacts" onPress={() => router.push({ pathname: '/import-contacts', params: { from: 'welcome' } })} />
            <Button title="Add someone myself" variant="secondary" onPress={() => router.push('/person/new')} />
            <Button title="Skip for now" variant="ghost" onPress={() => setStep(2)} />
          </>
        ) : null}
        {step === 1 && count > 0 ? <Button title="Continue" onPress={() => setStep(2)} /> : null}

        {step === 2 ? (
          <>
            <Button title="Turn on reminders" onPress={allowReminders} loading={busy} />
            <Button title="Not now" variant="ghost" onPress={finish} disabled={busy} />
          </>
        ) : null}
      </View>
    </View>
  );
}
