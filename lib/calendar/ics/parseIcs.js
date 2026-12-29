import ical from 'node-ical';
import { toDateKey } from '../dateUtils.js';

/** Müllkalender gelten für AT/DE; beide Länder haben dieselbe Ortszeit. */
const LOCAL_TIME_ZONE = 'Europe/Vienna';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Robuster ICS-Parser (eine gemeinsame Implementierung für Datei- und URL-Import).
 * Unterstützt CRLF/LF, folded lines, Escapes, VALUE=DATE, TZID, UTC, SUMMARY mit ':'.
 */
export function parseIcsHolidays(icsText, { year } = {}) {
  if (!icsText || typeof icsText !== 'string') {
    throw new Error('ICS-Inhalt fehlt oder ist ungültig');
  }

  const parsed = ical.sync.parseICS(icsText);
  const holidays = [];

  for (const key of Object.keys(parsed)) {
    const item = parsed[key];
    if (!item || item.type !== 'VEVENT') {
      continue;
    }

    const start = item.start;
    if (!start) {
      continue;
    }

    if (!(start instanceof Date)) {
      continue;
    }
    const timeZone = eventTimeZone(start);
    const dateKey = toEventDateKey(start, timeZone);

    const eventYear = Number(dateKey.slice(0, 4));
    if (year != null && eventYear !== Number(year)) {
      continue;
    }

    const name = unescapeIcsText(item.summary || 'Feiertag');

    // RRULE: einfache Expansion für jährliche Wiederholungen im Zieljahr
    if (item.rrule && year != null) {
      try {
        // Ein Tag Reserve je Seite, weil Mitternacht in der Zeitzone des Termins
        // in Serverzeit im Nachbarjahr liegen kann. Danach zählt das Kalenderdatum.
        const dates = item.rrule.between(
          new Date(new Date(year, 0, 1).getTime() - DAY_MS),
          new Date(new Date(year, 11, 31, 23, 59, 59).getTime() + DAY_MS),
          true
        );
        for (const occurrence of dates) {
          const occKey = toEventDateKey(occurrence, timeZone);
          if (Number(occKey.slice(0, 4)) !== Number(year)) {
            continue;
          }
          holidays.push({
            date: occKey,
            name,
            countryCode: 'CUSTOM',
          });
        }
        continue;
      } catch {
        // Fallback: einzelnes Event
      }
    }

    holidays.push({
      date: dateKey,
      name,
      countryCode: 'CUSTOM',
    });
  }

  holidays.sort((a, b) => a.date.localeCompare(b.date));
  return holidays;
}

/**
 * Zeitzone, in der das Kalenderdatum eines Termins zu lesen ist.
 * null: ganztägig oder ohne Zeitzone. node-ical legt solche Termine in
 * Serverzeit an, daher gelten dort die lokalen Kalenderkomponenten.
 */
function eventTimeZone(start) {
  if (start.dateOnly || !start.tz) {
    return null;
  }
  // UTC ist nur die Speicherform, gemeint ist der Tag vor Ort.
  if (/^(Etc\/)?(UTC|GMT|Z)$/i.test(start.tz)) {
    return LOCAL_TIME_ZONE;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: start.tz });
    return start.tz;
  } catch {
    // Unbekannte TZID: node-ical rechnet dann ebenfalls in Serverzeit.
    return null;
  }
}

function toEventDateKey(date, timeZone) {
  if (!timeZone) {
    return toDateKey(date);
  }
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function unescapeIcsText(value) {
  return String(value)
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}
