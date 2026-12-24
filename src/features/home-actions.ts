import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as QuickActions from 'expo-quick-actions';
import { useQuickActionRouting, type RouterAction } from 'expo-quick-actions/router';

import { describeDaysUntil } from '@/lib/dates';
import { getPersonDisplayName } from '@/lib/people';

import { sortUpcoming, useEvents } from './data';

/**
 * Press and hold the app icon: the next birthday (straight to a message when
 * it's within a week), Add someone, and Search people. Kept up to date as
 * dates change, and routed when chosen, including from a cold start.
 */
export function useHomeScreenActions() {
  useQuickActionRouting();
  const events = useEvents();

  useEffect(() => {
    if (Platform.OS === 'web' || !events.data) return;
    const next = sortUpcoming(events.data, 366).find((e) => e.event_type === 'birthday' && e.person);
    const items: RouterAction[] = [];
    if (next?.person) {
      const name = getPersonDisplayName(next.person);
      const soon = next.daysUntil <= 7;
      items.push({
        id: 'next-birthday',
        title: soon ? `Message ${name}` : `${name}'s birthday`,
        subtitle: `Birthday ${describeDaysUntil(next.daysUntil).toLowerCase()}`,
        icon: soon ? 'symbol:bubble.left' : 'symbol:gift',
        params: {
          // Plain strings: actions are stored by iOS, so params must be simple values.
          href: soon
            ? `/message?personId=${encodeURIComponent(next.person.id)}&eventId=${encodeURIComponent(next.id)}`
            : `/person/${encodeURIComponent(next.person.id)}`,
        },
      });
    }
    items.push(
      { id: 'add-person', title: 'Add someone', icon: 'symbol:person.badge.plus', params: { href: '/person/new' } },
      { id: 'search-people', title: 'Search people', icon: 'symbol:magnifyingglass', params: { href: '/people?search=1' } },
    );
    QuickActions.setItems(items).catch(() => undefined);
  }, [events.data]);
}
