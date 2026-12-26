import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';

import type { EventType } from '@/lib/dates';
import { ACTION_LATER, ACTION_MESSAGE, REMINDER_CATEGORY } from '@/lib/localReminders';
import { laterTime } from '@/lib/reminderPlan';
import { eventIdFromNotification } from '@/lib/push';
import { supabase } from '@/lib/supabase';

import { draftFor, openComposer, sendMessage } from './messaging';

/**
 * Handles taps on reminders: the notification itself opens the person's page
 * (or the key date when it isn't tied to anyone),
 * "Message" opens the composer for that person (or sends a simple note for a
 * date with no one attached), "Remind me later" re-schedules the same
 * reminder for this evening.
 * Web has no notifications: see reminder-taps.web.ts.
 */
export function useReminderTapRouting() {
  const router = useRouter();
  const lastResponse = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!lastResponse) return;
    Notifications.clearLastNotificationResponse();
    const { actionIdentifier, notification } = lastResponse;
    const content = notification.request.content;
    const data = (content.data ?? {}) as Record<string, unknown>;
    const eventId = eventIdFromNotification(lastResponse);

    // One reminder for several people: Today lists them, each with a Message button.
    if (data.shared === true && actionIdentifier !== ACTION_LATER) {
      router.navigate('/');
      return;
    }

    if (actionIdentifier === ACTION_MESSAGE) {
      // For a person: the composer, with drafts written for them.
      if (eventId && typeof data.person_name === 'string') {
        openComposer(router, { eventId });
        return;
      }
      const text = draftFor({
        personName: typeof data.person_name === 'string' ? data.person_name : null,
        eventType: (typeof data.event_type === 'string' ? data.event_type : 'custom') as EventType,
        eventTitle: typeof data.event_title === 'string' ? data.event_title : (content.title ?? ''),
        daysUntil: typeof data.days_until === 'number' ? data.days_until : 0,
      });
      // Give the app a moment to finish opening before presenting the sheet.
      const phone = typeof data.person_phone === 'string' ? data.person_phone : null;
      setTimeout(() => sendMessage(text, phone), 500);
      return;
    }

    if (actionIdentifier === ACTION_LATER) {
      const when = laterTime();
      Notifications.scheduleNotificationAsync({
        identifier: `flakey-later:${eventId ?? notification.request.identifier}`,
        content: {
          title: content.title ?? 'Reminder',
          body: content.body ?? '',
          data,
          categoryIdentifier: REMINDER_CATEGORY,
        },
        trigger: { type: SchedulableTriggerInputTypes.DATE, date: when, channelId: 'reminders' },
      })
        .then(() =>
          Alert.alert(
            'Okay, later',
            `I'll remind you again at ${when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`,
          ),
        )
        .catch(() => undefined);
      return;
    }

    if (data.digest) {
      router.navigate('/');
      return;
    }
    if (eventId) openReminder(router, eventId, typeof data.person_id === 'string' ? data.person_id : null);
  }, [lastResponse, router]);
}

/**
 * A reminder about someone opens their page, where the date sits under Key
 * dates beside Message and Call. A date with no one attached opens the date.
 * Reminders scheduled before person_id was added to the payload look the
 * person up from the date.
 */
async function openReminder(router: ReturnType<typeof useRouter>, eventId: string, personId: string | null) {
  let id = personId;
  if (!id) {
    const { data } = await supabase.from('events').select('person_id').eq('id', eventId).maybeSingle();
    id = data?.person_id ?? null;
  }
  if (id) router.push({ pathname: '/person/[id]', params: { id } });
  else router.push({ pathname: '/date/edit', params: { id: eventId } });
}
