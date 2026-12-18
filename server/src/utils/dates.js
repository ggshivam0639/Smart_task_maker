const IANA_NAME = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*$/;

/** True for an IANA timezone name the runtime understands (offset strings are rejected). */
export function isValidTimeZone(value) {
  if (typeof value !== 'string' || !IANA_NAME.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Calendar date (YYYY-MM-DD) of an instant in the given IANA timezone. */
export function localDateInTimeZone(date, timeZone = 'UTC') {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return new Date(date).toISOString().slice(0, 10);
  }
}

/** Shift a YYYY-MM-DD calendar date by whole days without involving a timezone. */
export function addDaysToDateString(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Weekday index (0 = Sunday) of a YYYY-MM-DD calendar date. */
export function weekdayOfDateString(dateString) {
  return new Date(`${dateString}T00:00:00Z`).getUTCDay();
}

/**
 * Convert a wall-clock date + time in an IANA timezone to the UTC instant.
 * Two passes settle offsets that change across a DST boundary.
 */
export function zonedTimeToUtc(dateString, timeString, timeZone = 'UTC') {
  const [year, month, day] = dateString.split('-').map(Number);
  const [hour, minute] = timeString.split(':').map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute, 0);

  const offsetAt = (instant) => {
    let parts;
    try {
      parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).formatToParts(new Date(instant));
    } catch {
      return 0;
    }
    const get = (type) => Number(parts.find((part) => part.type === type)?.value ?? 0);
    return (
      Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) -
      instant
    );
  };

  let guess = target - offsetAt(target);
  guess = target - offsetAt(guess);
  return new Date(guess);
}
