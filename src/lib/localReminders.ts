import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import { Platform } from 'react-native';

import { ID_PREFIX, planReminders, planWeeklyDigests, type ReminderEvent } from './reminderPlan';

export { describeCadence, REMINDER_HOUR, REMINDER_OFFSETS, tierFor } from './reminderPlan';
export type { ReminderEvent } from './reminderPlan';

/**
 * On-device reminders: the phone schedules its own notifications for upcoming
 * key dates, so reminders work offline and without any server push setup.
 * Cadence by relationship (see reminderPlan.ts): the inner circle get 30, 10,
 * 3 and 1 days before and the day itself; everyone else the day before and the
 * day. Plus a Sunday-evening digest of the week ahead.
 *
 * iOS keeps at most 64 pending local notifications per app, so we schedule the
 * soonest ones and top up every time the app opens or a date changes.
 */

const SIGNATURE_KEY = 'flakey.localReminders.signature';

/** Buttons on reminder notifications. Both open the app so they work even after it was closed. */
export const REMINDER_CATEGORY = 'flakey-reminder';
export const ACTION_MESSAGE = 'message';
export const ACTION_LATER = 'later';

let categoryReady: Promise<unknown> | null = null;
export function ensureReminderCategory(): Promise<unknown> {
  if (Platform.OS === 'web') return Promise.resolve();
  categoryReady ??= Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY, [
    { identifier: ACTION_MESSAGE, buttonTitle: 'Message', options: { opensAppToForeground: true } },
    { identifier: ACTION_LATER, buttonTitle: 'Remind me later', options: { opensAppToForeground: true } },
  ]).catch((e) => {
    categoryReady = null;
    throw e;
  });
  return categoryReady;
}

/**
 * Replaces this app's scheduled reminders with a fresh plan. Skips the work
 * when nothing changed since the last sync. Needs notification permission.
 */
export async function syncLocalReminders(events: ReminderEvent[]): Promise<number> {
  if (Platform.OS === 'web') return 0;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return 0;

  const plan = planReminders(events);
  const digests = planWeeklyDigests(events);
  const signature =
    'v6\n' +
    [
      ...plan.map((p) => `${p.id}@${p.fireAt.getTime()}|${p.title}|${p.body}`),
      ...digests.map((d) => `${d.id}@${d.fireAt.getTime()}|${d.body}`),
    ].join('\n');
  const previous = await AsyncStorage.getItem(SIGNATURE_KEY);
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ours = scheduled.filter((n) => n.identifier.startsWith(ID_PREFIX));
  if (previous === signature && ours.length === plan.length + digests.length) return plan.length;

  await ensureReminderCategory().catch(() => undefined);
  await Promise.all(ours.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  for (const p of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content: {
        title: p.title,
        body: p.body,
        categoryIdentifier: REMINDER_CATEGORY,
        data: {
          event_id: p.eventId,
          days_until: p.daysBefore,
          person_id: p.personId,
          person_name: p.personName,
          person_phone: p.personPhone,
          event_type: p.eventType,
          event_title: p.eventTitle,
          shared: p.shared,
        },
      },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: p.fireAt, channelId: 'reminders' },
    });
  }
  // Sunday-evening "this week" summaries. No buttons: tapping opens Today.
  for (const d of digests) {
    await Notifications.scheduleNotificationAsync({
      identifier: d.id,
      content: { title: d.title, body: d.body, data: { digest: true } },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: d.fireAt, channelId: 'reminders' },
    });
  }
  await AsyncStorage.setItem(SIGNATURE_KEY, signature);
  return plan.length;
}

/** Clears all scheduled reminders, e.g. on sign-out. */
export async function clearLocalReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled.filter((n) => n.identifier.startsWith(ID_PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  await AsyncStorage.removeItem(SIGNATURE_KEY);
}
