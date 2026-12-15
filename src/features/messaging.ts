import { Alert, Linking, Share } from 'react-native';

import { upcomingAge, type EventType } from '@/lib/dates';
import { checkInMessage, draftMessage, whatsappAppUrl } from '@/lib/messages';

/**
 * The one way Flakey sends a note: WhatsApp directly when it's installed
 * (fewest taps), otherwise the share sheet (Messages, Signal, email...).
 * Flakey stores no phone numbers, so the person picks the chat there.
 */
export async function sendMessage(text: string): Promise<void> {
  try {
    await Linking.openURL(whatsappAppUrl(text));
    return;
  } catch {
    // WhatsApp isn't installed: fall through to the share sheet.
  }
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
  eventType?: EventType;
  eventTitle?: string;
  daysUntil?: number;
  birthday?: string | null;
}): string {
  const name = personName ?? 'you';
  if (!eventType || daysUntil === undefined) return checkInMessage(name);
  const turning = eventType === 'birthday' && birthday ? upcomingAge(birthday) : null;
  return draftMessage({ name, eventType, eventTitle: eventTitle ?? '', daysUntil, turning });
}
