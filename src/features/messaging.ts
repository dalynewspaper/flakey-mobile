import type { useRouter } from 'expo-router';
import { Alert, Linking, Platform, Share } from 'react-native';

import { upcomingAge, type EventType } from '@/lib/dates';
import { checkInMessage, draftMessage, draftMessageVia, whatsappAppUrl } from '@/lib/messages';
import { normalizePhone, whatsappPhone } from '@/lib/phone';

/**
 * The one way Flakey sends a note.
 * - With an international number: straight into that person's WhatsApp chat,
 *   or their SMS thread if WhatsApp isn't installed.
 * - Without one: WhatsApp's chat picker, or the share sheet.
 */
export async function sendMessage(text: string, phone?: string | null): Promise<void> {
  const wa = whatsappPhone(phone);
  const attempts: string[] = [];
  if (wa) attempts.push(`whatsapp://send?phone=${wa}&text=${encodeURIComponent(text)}`);
  else attempts.push(whatsappAppUrl(text));
  const sms = normalizePhone(phone);
  if (sms) attempts.push(`sms:${sms}${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(text)}`);

  for (const url of attempts) {
    try {
      await Linking.openURL(url);
      return;
    } catch {
      // Not available on this phone: try the next way.
    }
  }
  try {
    await Share.share({ message: text });
  } catch (e) {
    Alert.alert("Couldn't open sharing", e instanceof Error ? e.message : 'Please try again.');
  }
}

export async function callPhone(phone: string): Promise<void> {
  const n = normalizePhone(phone);
  if (!n) return;
  try {
    await Linking.openURL(`tel:${n}`);
  } catch {
    Alert.alert("Couldn't start a call", 'This device may not be able to make calls.');
  }
}

export function draftFor({
  personName,
  eventType,
  eventTitle,
  daysUntil,
  birthday,
  to,
}: {
  personName: string | null;
  eventType?: EventType;
  eventTitle?: string;
  daysUntil?: number;
  birthday?: string | null;
  /** When it goes to someone else about them, such as a child's parent. */
  to?: string | null;
}): string {
  const name = personName ?? 'you';
  if (!eventType || daysUntil === undefined) return checkInMessage(to ?? name);
  const turning = eventType === 'birthday' && birthday ? upcomingAge(birthday) : null;
  if (to) return draftMessageVia({ to, name, eventType, eventTitle: eventTitle ?? '', daysUntil, turning });
  return draftMessage({ name, eventType, eventTitle: eventTitle ?? '', daysUntil, turning });
}

type AppRouter = ReturnType<typeof useRouter>;

/** Opens the message composer for a person, and optionally the occasion it's for. */
export function openComposer(router: AppRouter, { personId, eventId }: { personId?: string | null; eventId?: string | null }) {
  const params: { personId?: string; eventId?: string } = {};
  if (personId) params.personId = personId;
  if (eventId) params.eventId = eventId;
  router.push({ pathname: '/message', params });
}
