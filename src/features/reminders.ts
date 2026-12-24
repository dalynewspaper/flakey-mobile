import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getPersonDisplayName } from '@/lib/people';
import { syncLocalReminders, type ReminderEvent } from '@/lib/localReminders';
import { updateWidgets } from '@/widgets';

import { useEvents, type FlakeyEvent } from './data';

/** Dates to remind about: everything except people the user has muted. */
export function toReminderEvents(events: FlakeyEvent[] | undefined): ReminderEvent[] {
  return (events ?? []).filter((e) => !e.person?.reminders_muted).map((e) => ({
    id: e.id,
    title: e.title,
    date_value: e.date_value,
    date_type: e.date_type,
    event_type: e.event_type,
    personId: e.person_id,
    personName: e.person ? getPersonDisplayName(e.person) : null,
    personPhone: e.person?.phone ?? null,
    relationship: e.person?.relationship_type ?? null,
  }));
}

/**
 * Re-plans on-device reminders and refreshes the home screen widget whenever
 * dates change and each time the app comes to the foreground.
 */
export function useLocalReminderSync() {
  const events = useEvents();
  const data = events.data;

  useEffect(() => {
    if (!data) return;
    syncLocalReminders(toReminderEvents(data)).catch((e) => console.warn('Reminder sync failed', e));
    // The widget still shows muted people's dates: muting stops nudges, not the calendar.
    updateWidgets(
      data.map((e) => ({
        title: e.title,
        date_value: e.date_value,
        date_type: e.date_type,
        event_type: e.event_type,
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
