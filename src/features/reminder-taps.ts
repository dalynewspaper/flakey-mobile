import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';

import type { EventType } from '@/lib/dates';
import { ACTION_LATER, ACTION_MESSAGE, REMINDER_CATEGORY } from '@/lib/localReminders';
import { laterTime } from '@/lib/reminderPlan';
import { eventIdFromNotification } from '@/lib/push';

import { draftFor, openComposer, sendMessage } from './messaging';

/**
 * Handles taps on reminders: the notification itself opens the key date,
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
          Alert.alert('Okay, later', `I'll remind you again at ${when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`),
        )
        .catch(() => undefined);
      return;
    }

    if (data.digest) {
      router.navigate('/');
      return;
    }
    if (eventId) router.push({ pathname: '/date/edit', params: { id: eventId } });
  }, [lastResponse, router]);
}
