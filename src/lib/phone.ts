import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';

/**
 * Phone numbers as Flakey stores them: what the person typed or the contact
 * held, tidied to "+<digits>" when it's international, or just digits when
 * it's a local number. Pure for testing.
 */

/** Tidies a number: strips spaces and punctuation, turns a leading 00 into +. Empty becomes null. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const plus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  if (!plus && digits.startsWith('00')) return digits.length > 4 ? `+${digits.slice(2)}` : null;
  if (digits.length < 4) return null;
  digits = digits.slice(0, 15); // E.164 maximum
  return plus ? `+${digits}` : digits;
}

/**
 * The number to save: with its country code whenever we can work it out, using
 * the phone's region for numbers typed the local way ("087 123 4567" in Ireland).
 * Anything that isn't a real number there is kept as typed.
 */
export function phoneToSave(raw: string | null | undefined, region: string | null | undefined): string | null {
  const typed = normalizePhone(raw);
  if (!typed || typed.startsWith('+') || !region) return typed;
  const parsed = parsePhoneNumberFromString(typed, region.toUpperCase() as CountryCode);
  return parsed?.isValid() ? parsed.number : typed;
}

/** What someone sends Flakey to show the number is theirs. The server looks for FLAKEY- and the code. */
export function claimMessage(code: string): string {
  return `Connect my number to Flakey: FLAKEY-${code}`;
}

/**
 * WhatsApp needs the full international number without the +. Local numbers
 * (no country code) can't be used, so they return null and the caller falls
 * back to letting the person pick the chat.
 */
export function whatsappPhone(phone: string | null | undefined): string | null {
  const n = normalizePhone(phone);
  return n && n.startsWith('+') ? n.slice(1) : null;
}

/** Prefers a mobile number from a contact's list, else the first one. */
export function pickContactPhone(phones: { label?: string | null; number?: string | null }[] | null | undefined): string | null {
  if (!phones || phones.length === 0) return null;
  const mobile = phones.find((p) => /mobile|cell|iphone|handy/i.test(p.label ?? '') && p.number);
  return normalizePhone((mobile ?? phones.find((p) => p.number))?.number);
}

/** For display: groups digits a little so long numbers are readable. */
export function formatPhone(phone: string): string {
  if (!phone.startsWith('+')) return phone;
  const d = phone.slice(1);
  return `+${d.slice(0, d.length > 11 ? 3 : 2)} ${d.slice(d.length > 11 ? 3 : 2).replace(/(\d{3})(?=\d{3,})/g, '$1 ')}`.trim();
}
