import type { EventType } from './dates';

/**
 * Ready-to-send message drafts. Short, warm, and in the user's voice, so
 * "Message" from a reminder is one tap plus a contact. Pure for testing.
 */

const OCCASION: Partial<Record<EventType, string>> = {
  birthday: 'birthday',
  anniversary: 'anniversary',
  christmas: 'Christmas',
  mothers_day: "Mother's Day",
  fathers_day: "Father's Day",
  valentines: "Valentine's Day",
};

/** Picks a variant deterministically, so the same reminder always shows the same draft. */
function pick<T>(options: T[], seed: string): T {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return options[h % options.length];
}

export function draftMessage({
  name,
  eventType,
  eventTitle,
  daysUntil,
  turning,
  seed = '',
}: {
  name: string;
  eventType: EventType;
  eventTitle: string;
  daysUntil: number;
  /** Age they turn, when known, for milestone wording. */
  turning?: number | null;
  seed?: string;
}): string {
  const s = seed || `${name}|${eventTitle}`;

  if (eventType === 'birthday') {
    const milestone = turning && turning % 10 === 0 ? ` ${turning}! What a milestone.` : '';
    if (daysUntil <= 0) {
      return (
        pick(
          [
            `Happy birthday, ${name}! 🎉 Hope today's a brilliant one.`,
            `Happy birthday ${name}! Thinking of you today, have the best day.`,
            `Happy birthday, ${name}! 🎂 Hope you're properly spoiled today.`,
          ],
          s,
        ) + milestone
      );
    }
    if (daysUntil === 1) return `${name}, it's your birthday tomorrow! Any plans? Hope it's a great one.${milestone}`;
    return `${name}, your birthday's coming up! Are you doing anything to celebrate?`;
  }

  const occasion = OCCASION[eventType];
  if (eventType === 'anniversary') {
    return daysUntil <= 0 ? `Happy anniversary, ${name}! ❤️` : `Happy early anniversary, ${name}! ❤️`;
  }
  if (occasion) {
    return daysUntil <= 0 ? `Happy ${occasion}, ${name}! Thinking of you today.` : `Happy early ${occasion}, ${name}!`;
  }
  // Custom dates: keep it open-ended.
  return daysUntil <= 0 ? `Thinking of you today, ${name}. ${eventTitle}!` : `Hey ${name}, ${eventTitle} is coming up. Thinking of you!`;
}

/** The ask-for-their-birthday message. Same wording as the web app. */
export function askBirthdayMessage(name: string, link: string): string {
  return (
    `Hey ${name} 👋 random one: I'm putting together a little list so I stop being that friend who forgets birthdays. ` +
    `Mind dropping yours here? Takes 10 seconds, promise:\n\n${link}`
  );
}

export const WEB_APP_URL = 'https://flakey.app';

export function birthdayRequestLink(name: string, token: string): string {
  return `${WEB_APP_URL}/birthday-request/${encodeURIComponent(name)}?t=${encodeURIComponent(token)}`;
}
