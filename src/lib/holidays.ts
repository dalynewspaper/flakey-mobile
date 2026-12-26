/**
 * When Mother's Day and Father's Day fall, by country and year. They move
 * every year and differ between countries, so they are worked out here and
 * never read from a stored date. The web app and the reminder server carry an
 * identical copy of this file: change all three together.
 */

type Rule =
  | { sunday: number; month: number } // nth Sunday of a month (1 to 12); -1 is the last
  | { month: number; day: number } // the same date every year
  | { easter: number } // days from Easter Sunday
  | 'france';

const MAY_SECOND: Rule = { month: 5, sunday: 2 };
const MAY_FIRST: Rule = { month: 5, sunday: 1 };
const JUNE_SECOND: Rule = { month: 6, sunday: 2 };
const JUNE_THIRD: Rule = { month: 6, sunday: 3 };
const NOVEMBER_SECOND: Rule = { month: 11, sunday: 2 };
const SEPTEMBER_FIRST: Rule = { month: 9, sunday: 1 };
const ST_JOSEPH: Rule = { month: 3, day: 19 };
const MOTHERING_SUNDAY: Rule = { easter: -21 };

export const HOLIDAY_COUNTRIES = {
  AU: { name: 'Australia', mothers_day: MAY_SECOND, fathers_day: SEPTEMBER_FIRST },
  AT: { name: 'Austria', mothers_day: MAY_SECOND, fathers_day: JUNE_SECOND },
  BE: { name: 'Belgium', mothers_day: MAY_SECOND, fathers_day: JUNE_SECOND },
  BR: { name: 'Brazil', mothers_day: MAY_SECOND, fathers_day: { month: 8, sunday: 2 } },
  CA: { name: 'Canada', mothers_day: MAY_SECOND, fathers_day: JUNE_THIRD },
  DK: { name: 'Denmark', mothers_day: MAY_SECOND, fathers_day: { month: 6, day: 5 } },
  FI: { name: 'Finland', mothers_day: MAY_SECOND, fathers_day: NOVEMBER_SECOND },
  FR: { name: 'France', mothers_day: 'france', fathers_day: JUNE_THIRD },
  DE: { name: 'Germany', mothers_day: MAY_SECOND, fathers_day: { easter: 39 } },
  IE: { name: 'Ireland', mothers_day: MOTHERING_SUNDAY, fathers_day: JUNE_THIRD },
  IT: { name: 'Italy', mothers_day: MAY_SECOND, fathers_day: ST_JOSEPH },
  NL: { name: 'Netherlands', mothers_day: MAY_SECOND, fathers_day: JUNE_THIRD },
  NZ: { name: 'New Zealand', mothers_day: MAY_SECOND, fathers_day: SEPTEMBER_FIRST },
  NO: { name: 'Norway', mothers_day: { month: 2, sunday: 2 }, fathers_day: NOVEMBER_SECOND },
  PL: { name: 'Poland', mothers_day: { month: 5, day: 26 }, fathers_day: { month: 6, day: 23 } },
  PT: { name: 'Portugal', mothers_day: MAY_FIRST, fathers_day: ST_JOSEPH },
  ES: { name: 'Spain', mothers_day: MAY_FIRST, fathers_day: ST_JOSEPH },
  SE: { name: 'Sweden', mothers_day: { month: 5, sunday: -1 }, fathers_day: NOVEMBER_SECOND },
  CH: { name: 'Switzerland', mothers_day: MAY_SECOND, fathers_day: { month: 6, sunday: 1 } },
  GB: { name: 'United Kingdom', mothers_day: MOTHERING_SUNDAY, fathers_day: JUNE_THIRD },
  US: { name: 'United States', mothers_day: MAY_SECOND, fathers_day: JUNE_THIRD },
} as const satisfies Record<string, { name: string; mothers_day: Rule; fathers_day: Rule }>;

export type HolidayCountry = keyof typeof HOLIDAY_COUNTRIES;
export type MovingHoliday = 'mothers_day' | 'fathers_day';

/** Used until a country is known. */
export const DEFAULT_COUNTRY: HolidayCountry = 'US';

export function asHolidayCountry(code: string | null | undefined): HolidayCountry | null {
  const upper = code?.toUpperCase();
  return upper && Object.prototype.hasOwnProperty.call(HOLIDAY_COUNTRIES, upper) ? (upper as HolidayCountry) : null;
}

export function isMovingHoliday(eventType: string | null | undefined): eventType is MovingHoliday {
  return eventType === 'mothers_day' || eventType === 'fathers_day';
}

/** Easter Sunday (Gregorian calendar, Meeus/Jones/Butcher). */
function easter(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

function sundayOf(year: number, month: number, nth: number): Date {
  if (nth < 0) {
    const last = new Date(year, month, 0);
    return new Date(year, month - 1, last.getDate() - last.getDay());
  }
  const first = new Date(year, month - 1, 1).getDay();
  return new Date(year, month - 1, 1 + ((7 - first) % 7) + (nth - 1) * 7);
}

/** The day itself, as a local calendar date. Unknown countries use the default. */
export function movingHolidayDate(holiday: MovingHoliday, year: number, country: string | null | undefined): Date {
  const rule: Rule = HOLIDAY_COUNTRIES[asHolidayCountry(country) ?? DEFAULT_COUNTRY][holiday];
  if (rule === 'france') {
    // The last Sunday in May, or the first in June when that is Pentecost.
    const lastInMay = sundayOf(year, 5, -1);
    const e = easter(year);
    const pentecost = new Date(year, e.getMonth(), e.getDate() + 49);
    return lastInMay.getTime() === pentecost.getTime() ? sundayOf(year, 6, 1) : lastInMay;
  }
  if ('easter' in rule) {
    const e = easter(year);
    return new Date(year, e.getMonth(), e.getDate() + rule.easter);
  }
  if ('day' in rule) return new Date(year, rule.month - 1, rule.day);
  return sundayOf(year, rule.month, rule.sunday);
}
