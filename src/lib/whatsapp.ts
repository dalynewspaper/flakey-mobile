import type { Database } from './database.types';

type EventType = Database['public']['Enums']['event_type'];

/** Messages for the day itself, by occasion. */
const ON_THE_DAY: Record<EventType, (name: string) => string> = {
  birthday: (n) => `Happy birthday, ${n}! Hope you have a lovely day.`,
  anniversary: (n) => `Happy anniversary, ${n}! Thinking of you today.`,
  christmas: (n) => `Merry Christmas, ${n}! Hope you have a lovely day.`,
  mothers_day: (n) => `Happy Mother's Day, ${n}! Thank you for everything.`,
  fathers_day: (n) => `Happy Father's Day, ${n}! Thank you for everything.`,
  valentines: (n) => `Happy Valentine's Day, ${n} ❤️`,
  custom: (n) => `Hi ${n}, thinking of you today.`,
};

function checkIn(name: string): string {
  return `Hi ${name}, thinking of you. How are you doing?`;
}

/**
 * A short, editable draft for a WhatsApp message. On the day it marks the
 * occasion; before a birthday it asks about plans; otherwise it's a check-in.
 */
export function draftMessage(name: string, occasion?: { eventType: EventType; daysUntil: number }): string {
  if (!occasion) return checkIn(name);
  if (occasion.daysUntil === 0) return ON_THE_DAY[occasion.eventType](name);
  if (occasion.eventType === 'birthday') {
    const when = occasion.daysUntil === 1 ? 'tomorrow' : `in ${occasion.daysUntil} days`;
    return `Hi ${name}! Your birthday is ${when}. Any plans?`;
  }
  return checkIn(name);
}

/**
 * Link that opens WhatsApp with the text filled in. People have no phone number
 * in Flakey yet, so WhatsApp asks which chat to send it to.
 */
export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
