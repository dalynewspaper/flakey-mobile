import { Link, useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import type { SwipeAction } from '@/ui/swipe-row';

import { callPhone, openComposer } from './messaging';
import { usePins } from './pinned-people';

type Who = { id: string; phone: string | null };

/**
 * The same few actions everywhere a person appears in a list:
 * swipe left to Message, swipe right to Call, or press and hold for a
 * preview of their page with Message, Call, Add a date, Pin and Edit.
 */
export function usePersonQuickActions() {
  const router = useRouter();
  const pins = usePins();
  return (person: Who | null | undefined, eventId?: string | null) => {
    if (!person) return { start: undefined, end: undefined, menu: undefined };
    const message = () => openComposer(router, { personId: person.id, eventId: eventId ?? undefined });
    const call = person.phone ? () => callPhone(person.phone!) : undefined;
    const start: SwipeAction | undefined = call ? { label: 'Call', onPress: call, tone: 'ink' } : undefined;
    const end: SwipeAction = { label: 'Message', onPress: message, tone: 'accent' };
    const menu: ReactElement[] = [
      <Link.MenuAction key="message" icon="bubble.left" onPress={message}>
        Message
      </Link.MenuAction>,
      ...(call
        ? [
            <Link.MenuAction key="call" icon="phone" onPress={call}>
              Call
            </Link.MenuAction>,
          ]
        : []),
      <Link.MenuAction
        key="date"
        icon="calendar.badge.plus"
        onPress={() => router.push({ pathname: '/date/edit', params: { personId: person.id } })}>
        Add a date
      </Link.MenuAction>,
      <Link.MenuAction key="pin" icon={pins.isPinned(person.id) ? 'pin.slash' : 'pin'} onPress={() => pins.toggle(person.id)}>
        {pins.isPinned(person.id) ? 'Unpin from Today' : 'Pin to Today'}
      </Link.MenuAction>,
      <Link.MenuAction key="edit" icon="pencil" onPress={() => router.push({ pathname: '/person/edit', params: { id: person.id } })}>
        Edit
      </Link.MenuAction>,
    ];
    return { start, end, menu };
  };
}
