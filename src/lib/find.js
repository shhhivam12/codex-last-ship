import flights from '../data/flights.json' with { type: 'json' };
import { AIRLINES } from '../data/aircraft.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = `(${MONTHS.join('|')})[a-z]*`;
const CODES = Object.keys(AIRLINES).join('|');

const all = Object.entries(flights).flatMap(([route, list]) =>
  list.map(([number, departs, arrives]) => ({ number, departs, arrives, route, airline: AIRLINES[number.slice(0, 2)].name })),
);
const byNumber = Map.groupBy ? Map.groupBy(all, (f) => f.number) : all.reduce((m, f) => m.set(f.number, [...(m.get(f.number) ?? []), f]), new Map());

export const flightsOn = (route) => all.filter((f) => f.route === route);
export const findFlight = (number, route) => (byNumber.get(number) ?? []).find((f) => !route || f.route === route);

export const isoDay = (date) => new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);
export const addDays = (iso, days) => new Date(Date.parse(`${iso}T00:00Z`) + days * 86400000).toISOString().slice(0, 10);

const build = (year, month, day) => {
  const d = new Date(Date.UTC(year, month, day));
  return d.getUTCMonth() === month ? d.toISOString().slice(0, 10) : null;
};

function readDate(text, today) {
  const year = Number(today.slice(0, 4));
  const upcoming = (month, day) => {
    const thisYear = build(year, month, day);
    return thisYear && thisYear < today ? build(year + 1, month, day) : thisYear;
  };
  let m = text.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/);
  if (m) return build(+m[1], m[2] - 1, +m[3]);
  m = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/);
  if (m) return build(+m[3], m[2] - 1, +m[1]);
  m = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s,-]*${MONTH}(?:[\\s,'-]*(20\\d\\d))?\\b`, 'i'));
  if (m) return m[3] ? build(+m[3], MONTHS.indexOf(m[2].toLowerCase()), +m[1]) : upcoming(MONTHS.indexOf(m[2].toLowerCase()), +m[1]);
  m = text.match(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:[\\s,]+(20\\d\\d))?\\b`, 'i'));
  if (m) return m[3] ? build(+m[3], MONTHS.indexOf(m[1].toLowerCase()), +m[2]) : upcoming(MONTHS.indexOf(m[1].toLowerCase()), +m[2]);
  return null;
}

// Reads a flight number, or a whole pasted booking, and returns the flights we know in it.
export function readBooking(text, today = isoDay(new Date())) {
  const numbers = [...new Set([...text.matchAll(new RegExp(`(?<![A-Z0-9])(${CODES})[\\s-]*0*(\\d{2,4})(?![0-9])`, 'gi'))].map((m) => (m[1] + m[2]).toUpperCase()))];
  return {
    numbers,
    matches: numbers.flatMap((n) => byNumber.get(n) ?? []),
    date: readDate(text, today),
  };
}
