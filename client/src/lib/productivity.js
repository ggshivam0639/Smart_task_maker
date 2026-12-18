import {
  addDays,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isSameYear,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

// Weeks start on Monday everywhere in the app.
export const WEEK_OPTIONS = { weekStartsOn: 1 };
export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Local calendar date key, matching the server's YYYY-MM-DD habit-log dates. */
export function toDateKey(date) {
  return format(date, 'yyyy-MM-dd');
}

export function formatDateRange(start, end) {
  if (isSameYear(start, end)) {
    return `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`;
  }
  return `${format(start, 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`;
}

export function weekRange(anchor) {
  const start = startOfWeek(anchor, WEEK_OPTIONS);
  const end = endOfDay(addDays(start, 6));
  return {
    start: startOfDay(start),
    end,
    days: eachDayOfInterval({ start, end }),
    label: formatDateRange(start, end),
  };
}

export function monthRange(anchor) {
  const gridStart = startOfWeek(startOfMonth(anchor), WEEK_OPTIONS);
  const gridEnd = endOfDay(endOfWeek(endOfMonth(anchor), WEEK_OPTIONS));
  return {
    start: startOfDay(gridStart),
    end: gridEnd,
    days: eachDayOfInterval({ start: gridStart, end: gridEnd }),
    monthIndex: anchor.getMonth(),
    label: format(anchor, 'MMMM yyyy'),
  };
}

/** Visible window for a calendar view; the browser's local clock defines the days. */
export function calendarRange(view, anchor) {
  if (view === 'day') {
    return {
      start: startOfDay(anchor),
      end: endOfDay(anchor),
      days: [anchor],
      label: format(anchor, 'EEEE, d MMMM yyyy'),
    };
  }
  if (view === 'month') return monthRange(anchor);
  return weekRange(anchor);
}

export function formatDuration(minutes) {
  const total = Math.max(0, Math.round(minutes ?? 0));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// Focus timer state survives reloads (and accidental tab closes) in localStorage.
export const TIMER_PRESETS = [15, 25, 45, 60];
export const DEFAULT_TIMER = { minutes: 25, remaining: 25 * 60, endsAt: null };
const TIMER_KEY = 'stm_focus_timer';

export function loadTimer() {
  try {
    const stored = JSON.parse(localStorage.getItem(TIMER_KEY) ?? 'null');
    if (!stored || typeof stored !== 'object') return DEFAULT_TIMER;
    const minutes =
      Number.isInteger(stored.minutes) && stored.minutes >= 1 && stored.minutes <= 180
        ? stored.minutes
        : DEFAULT_TIMER.minutes;
    const remaining = Number.isFinite(stored.remaining)
      ? Math.min(Math.max(Math.round(stored.remaining), 0), minutes * 60)
      : minutes * 60;
    const endsAt = Number.isFinite(stored.endsAt) ? stored.endsAt : null;
    // A timer that ran out while the tab was closed resets instead of logging,
    // so reopening the page cannot double-count a finished session.
    if (endsAt !== null && endsAt <= Date.now()) {
      return { minutes, remaining: minutes * 60, endsAt: null };
    }
    return { minutes, remaining, endsAt };
  } catch {
    return DEFAULT_TIMER;
  }
}

export function saveTimer(timer) {
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
  } catch {
    // Storage unavailable (private mode / quota): the in-memory timer still works.
  }
}
