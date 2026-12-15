import { Alert, Share } from 'react-native';

import { upcomingAge, type EventType } from '@/lib/dates';
import { draftMessage } from '@/lib/messages';

/**
 * Opens the system share sheet with a drafted note, so the user picks
 * WhatsApp, iMessage or anything else and the contact there. Flakey doesn't
 * store phone numbers, so this needs no extra data or permissions.
 */
export async function shareMessage(text: string): Promise<void> {
  try {
    await Share.share({ message: text });
  } catch (e) {
    Alert.alert("Couldn't open sharing", e instanceof Error ? e.message : 'Please try again.');
  }
}

export function draftFor({
  personName,
  eventType,
  eventTitle,
  daysUntil,
  birthday,
}: {
  personName: string | null;
  eventType: EventType;
  eventTitle: string;
  daysUntil: number;
  birthday?: string | null;
}): string {
  const turning = eventType === 'birthday' && birthday ? upcomingAge(birthday) : null;
  return draftMessage({ name: personName ?? 'you', eventType, eventTitle, daysUntil, turning });
}
