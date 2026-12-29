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

    // Wiederholungen im Zieljahr auflösen, auch wenn die Serie früher beginnt.
    // Gestrichene (EXDATE) und verschobene (RECURRENCE-ID) Termine zählen mit.
    if (item.rrule && year != null) {
      try {
        // Ein Tag Reserve je Seite, weil Mitternacht in der Zeitzone des Termins
        // in Serverzeit im Nachbarjahr liegen kann. Danach zählt das Kalenderdatum.
        const instances = ical.expandRecurringEvent(item, {
          from: new Date(new Date(year, 0, 1).getTime() - DAY_MS),
          to: new Date(new Date(year, 11, 31, 23, 59, 59).getTime() + DAY_MS),
        });
        for (const instance of instances) {
          const date = toEventDateKey(instance.start, eventTimeZone(instance.start));
          if (Number(date.slice(0, 4)) !== Number(year)) {
            continue;
          }
          holidays.push({
            date,
            name: unescapeIcsText(instance.summary || 'Feiertag'),
            countryCode: 'CUSTOM',
          });
        }
        continue;
      } catch {
        // Fallback: einzelnes Event
      }
    }

    const dateKey = toEventDateKey(start, eventTimeZone(start));
    if (year != null && Number(dateKey.slice(0, 4)) !== Number(year)) {
      continue;
    }

    const name = unescapeIcsText(item.summary || 'Feiertag');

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
