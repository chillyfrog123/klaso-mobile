export type CalendarCategory =
  "test" | "quiz" | "homework" | "teacher_absence" | "other";
export type CalendarView = "week" | "month";
export type CalendarEvent = {
  id: string;
  date: string;
  title: string;
  kind: string;
  category: CalendarCategory;
  start: string | null;
  end: string | null;
  lesson: string | null;
  lesson_end?: string | null;
  subject: string;
  description: string;
  teacher?: string;
};

type CalendarLesson = {
  date: string;
  number: string | number;
  from: string;
  to: string;
  subject: string;
  teacher?: string;
};

// Calendar dates are school wall dates, not instants. Use UTC for arithmetic
// on the date strings so remote time zones and DST do not change the grid.
export function calendarDate(day: string) {
  return new Date(day.slice(0, 10) + "T12:00:00Z");
}

function dateKey(day: Date) {
  return day.toISOString().slice(0, 10);
}

function shiftDay(day: Date, count: number) {
  const copy = new Date(day);
  copy.setUTCDate(copy.getUTCDate() + count);
  return copy;
}

function monthStart(anchor: string) {
  return anchor.slice(0, 7) + "-01";
}

const mondayOffset = (day: Date) => (day.getUTCDay() + 6) % 7;

export function calendarDays(anchor: string, view: CalendarView): string[] {
  const first = calendarDate(view === "month" ? monthStart(anchor) : anchor);
  const start = shiftDay(first, -mondayOffset(first));
  let count = 7;

  if (view === "month") {
    const nextMonth = new Date(first);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const last = shiftDay(nextMonth, -1);
    count = Math.ceil((mondayOffset(first) + last.getUTCDate()) / 7) * 7;
  }
  return Array.from({ length: count }, (_, index) =>
    dateKey(shiftDay(start, index)),
  );
}

export function calendarMonths(anchor: string, view: CalendarView): string[] {
  return [...new Set(calendarDays(anchor, view).map(monthStart))];
}

export function moveCalendarAnchor(
  anchor: string,
  view: CalendarView,
  direction: -1 | 1,
) {
  const day = calendarDate(anchor);
  if (view === "week") return dateKey(shiftDay(day, 7 * direction));
  const dayOfMonth = day.getUTCDate();
  day.setUTCDate(1);
  day.setUTCMonth(day.getUTCMonth() + direction);
  const followingMonth = new Date(day);
  followingMonth.setUTCMonth(followingMonth.getUTCMonth() + 1);
  const lastDay = shiftDay(followingMonth, -1).getUTCDate();
  day.setUTCDate(Math.min(dayOfMonth, lastDay));
  return dateKey(day);
}

function clockMinutes(time: string | null) {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(time?.trim() ?? "");
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

function lessonNumber(value: string | number | null) {
  const text = String(value ?? "").trim();
  return /^\d+$/.test(text) ? Number(text) : null;
}

function normalizeScope(value: string) {
  const text = value
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("pl");
  return /^[-–—]+$/.test(text) ? "" : text;
}

export function eventsForLesson(
  events: readonly CalendarEvent[],
  lesson: CalendarLesson,
): CalendarEvent[] {
  const from = clockMinutes(lesson.from);
  const to = clockMinutes(lesson.to);
  const number = lessonNumber(lesson.number);
  const subject = normalizeScope(lesson.subject);
  const teacher = normalizeScope(lesson.teacher ?? "");

  return events.filter((event) => {
    if (event.date.slice(0, 10) !== lesson.date.slice(0, 10)) return false;
    const eventSubject = normalizeScope(event.subject);
    const eventTeacher = normalizeScope(event.teacher ?? "");
    if (eventSubject && eventSubject !== subject) return false;
    if (eventTeacher && eventTeacher !== teacher) return false;

    const slot = lessonNumber(event.lesson);
    if (slot !== null) {
      const through = lessonNumber(event.lesson_end ?? null) ?? slot;
      return (
        number !== null && number >= slot && number <= Math.max(slot, through)
      );
    }

    const start = clockMinutes(event.start);
    if (start !== null) {
      if (from === null || to === null || to <= from) return false;
      const end = clockMinutes(event.end);
      if (end !== null && end > start) return start < to && end > from;
      return start >= from && start < to;
    }
    // A date-only event without a specific subject belongs in the calendar,
    // not on every lesson on that date. A named teacher absence is scoped too.
    return Boolean(
      eventSubject || (event.category === "teacher_absence" && eventTeacher),
    );
  });
}
