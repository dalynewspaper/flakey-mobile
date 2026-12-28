import { useEffect } from 'react';
import { AppState } from 'react-native';

import { birthdayFor } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';
import { syncLocalReminders, type ReminderEvent } from '@/lib/localReminders';
import { updateWidgets } from '@/widgets';

import { useEvents, type FlakeyEvent } from './data';
import { readHandled, useHandled } from './handled';

/** Dates to remind about: everything except people the user has muted, with dates done or snoozed on Today. */
export function toReminderEvents(events: FlakeyEvent[] | undefined): ReminderEvent[] {
  const handled = readHandled(events?.[0]?.user_id);
  return (events ?? [])
    .filter((e) => !e.person?.reminders_muted)
    .map((e) => ({
      id: e.id,
      title: e.title,
      date_value: e.date_value,
      date_type: e.date_type,
      event_type: e.event_type,
      country: e.country,
      personId: e.person_id,
      personName: e.person ? getPersonDisplayName(e.person) : null,
      personPhone: e.person?.phone ?? null,
      relationship: e.person?.relationship_type ?? null,
      via: e.via,
      birthday: birthdayFor(e),
      handled,
    }));
}

/**
 * Re-plans on-device reminders and refreshes the home screen widget whenever
 * dates change and each time the app comes to the foreground.
 */
export function useLocalReminderSync() {
  const events = useEvents();
  const data = events.data;
  // Re-plan when a date is marked done or snoozed (and once the list loads).
  const handled = useHandled().map;

  useEffect(() => {
    if (!data) return;
    syncLocalReminders(toReminderEvents(data)).catch((e) => console.warn('Reminder sync failed', e));
  }, [data, handled]);

  useEffect(() => {
    if (!data) return;
    // The widget still shows muted people's dates: muting stops nudges, not the calendar.
    updateWidgets(
      data.map((e) => ({
        title: e.title,
        date_value: e.date_value,
        date_type: e.date_type,
        event_type: e.event_type,
        country: e.country,
        personName: e.person ? getPersonDisplayName(e.person) : null,
      })),
    );
  }, [data]);

  useEffect(() => {
    if (!data) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncLocalReminders(toReminderEvents(data)).catch(() => undefined);
    });
    return () => sub.remove();
  }, [data]);
}
