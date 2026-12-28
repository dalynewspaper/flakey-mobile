import type { EventType } from './dates';

/**
 * Ready-to-send message drafts. Short, warm, and in the user's voice, so
 * "Message" from a reminder is one tap plus a contact. Pure for testing.
 */

/** Picks a variant deterministically, so the same reminder always shows the same draft. */
function pick<T>(options: T[], seed: string): T {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return options[h % options.length];
}

/** No occasion (e.g. "Message" on a profile): a simple check-in. */
export function checkInMessage(name: string): string {
  return `Hi ${name}, thinking of you. How are you doing?`;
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
    const when = daysUntil === 1 ? 'tomorrow' : `in ${daysUntil} days`;
    return `Hi ${name}! Your birthday is ${when}. Any plans?${milestone}`;
  }

  if (daysUntil > 0) {
    // Before other occasions there's nothing to wish yet: just check in.
    return checkInMessage(name);
  }
  if (eventType === 'anniversary') return `Happy anniversary, ${name}! ❤️`;
  if (eventType === 'mothers_day') return `Happy Mother's Day, ${name}! Thank you for everything.`;
  if (eventType === 'fathers_day') return `Happy Father's Day, ${name}! Thank you for everything.`;
  if (eventType === 'christmas') return `Merry Christmas, ${name}! Hope you have a lovely day.`;
  if (eventType === 'valentines') return `Happy Valentine's Day, ${name} ❤️`;
  return `Thinking of you today, ${name}. ${eventTitle}!`;
}

/** A note to a parent (or partner) about someone's day: "Happy birthday to Finn, 9 today!" */
export function draftMessageVia({
  to,
  name,
  eventType,
  eventTitle,
  daysUntil,
  turning,
}: {
  /** Who receives it. */
  to: string;
  /** Whose day it is. */
  name: string;
  eventType: EventType;
  eventTitle: string;
  daysUntil: number;
  turning?: number | null;
}): string {
  if (eventType === 'birthday') {
    if (daysUntil <= 0) return `Happy birthday to ${name}${turning ? `, ${turning} today` : ''}! 🎉 Hope you all have a lovely day.`;
    const when = daysUntil === 1 ? 'tomorrow' : `in ${daysUntil} days`;
    return `Hi ${to}! ${turning ? `${name} turns ${turning} ${when}` : `${name}'s birthday is ${when}`}. Any plans?`;
  }
  if (daysUntil > 0) return checkInMessage(to);
  if (eventType === 'christmas') return `Merry Christmas to you and ${name}! Hope you have a lovely day.`;
  return `Thinking of you and ${name} today, ${to}. ${eventTitle}!`;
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

/** Opens WhatsApp itself (not the wa.me web page) with the text filled in; WhatsApp then asks which chat. */
export function whatsappAppUrl(text: string): string {
  return `whatsapp://send?text=${encodeURIComponent(text)}`;
}

/**
 * Options for the composer: personalised drafts first (when they've arrived),
 * then the simple template as a dependable fallback. Trimmed, de-duplicated,
 * and capped so the sheet stays short.
 */
export function composeOptions(personalised: string[] | null | undefined, template: string, max = 4): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...(personalised ?? []), template]) {
    const text =
      typeof raw === 'string'
        ? raw
            .trim()
            .replace(/^["“]|["”]$/g, '')
            .trim()
        : '';
    const key = text.toLocaleLowerCase();
    if (!text || text.length > 600 || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= max) break;
  }
  if (!out.includes(template.trim()) && template.trim()) out[out.length - 1] = template.trim();
  return out;
}
