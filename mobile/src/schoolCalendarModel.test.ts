import { describe, expect, it } from "vitest";
import {
  calendarDays,
  calendarMonths,
  eventsForLesson,
  moveCalendarAnchor,
  type CalendarEvent,
} from "./schoolCalendarModel";

describe("school calendar periods", () => {
  it("lays out the month Monday through Sunday, including neighboring days", () => {
    const days = calendarDays("2026-03-19", "month");
    expect(days).toHaveLength(42);
    expect(days.slice(0, 7)).toEqual([
      "2026-02-23",
      "2026-02-24",
      "2026-02-25",
      "2026-02-26",
      "2026-02-27",
      "2026-02-28",
      "2026-03-01",
    ]);
    expect(days.at(-1)).toBe("2026-04-05");
    expect(calendarDays("2027-02-15", "month")).toHaveLength(28);
  });

  it("uses both month requests when a week spans a year boundary", () => {
    expect(calendarDays("2026-12-31", "week")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(calendarMonths("2026-12-31", "week")).toEqual([
      "2026-12-01",
      "2027-01-01",
    ]);
    expect(calendarMonths("2026-03-19", "month")).toEqual([
      "2026-02-01",
      "2026-03-01",
      "2026-04-01",
    ]);
  });

  it("moves by exactly a week or clamps the reference day in a shorter month", () => {
    expect(moveCalendarAnchor("2026-10-25", "week", 1)).toBe("2026-11-01");
    expect(moveCalendarAnchor("2027-01-31", "month", 1)).toBe("2027-02-28");
    expect(moveCalendarAnchor("2027-01-01", "month", -1)).toBe("2026-12-01");
  });
});

const event = (
  id: string,
  attributes: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id,
  date: "2026-12-03",
  title: id,
  kind: "Sprawdzian",
  category: "test",
  start: null,
  end: null,
  lesson: null,
  subject: "",
  description: "",
  ...attributes,
});
const lesson = {
  date: "2026-12-03",
  number: "2",
  from: "08:45",
  to: "09:30",
  subject: "Język polski",
  teacher: "Jan Kowalski",
};

describe("calendar events on timetable lessons", () => {
  it("uses an explicit lesson number rather than guessing from the title or time", () => {
    const events = [
      event("explicit", { lesson: "02" }),
      event("other lesson", { lesson: "3", start: "09:00" }),
      event("different day", { lesson: "2", date: "2026-12-04" }),
      event("different subject", { lesson: "2", subject: "Matematyka" }),
    ];
    expect(eventsForLesson(events, lesson).map(({ id }) => id)).toEqual([
      "explicit",
    ]);
  });

  it("matches time by half-open overlap and never repeats a boundary event on two lessons", () => {
    const events = [
      event("point at start", { start: "08:45" }),
      event("point at end", { start: "09:30" }),
      event("range crossing start", { start: "08:30", end: "08:50" }),
      event("range ending at start", { start: "08:30", end: "08:45" }),
      event("different subject", { start: "09:00", subject: "Matematyka" }),
    ];
    expect(eventsForLesson(events, lesson).map(({ id }) => id)).toEqual([
      "point at start",
      "range crossing start",
    ]);
  });

  it("falls back to the same subject only for events without lesson and time", () => {
    expect(
      eventsForLesson(
        [
          event("same subject", { subject: "  JĘZYK   POLSKI  " }),
          event("unscoped"),
          event("before", { start: "07:50", subject: "Język polski" }),
          event("other subject", { subject: "Polski" }),
        ],
        lesson,
      ).map(({ id }) => id),
    ).toEqual(["same subject"]);
  });
});

it("associates a named teacher absence only with that teacher and respects lesson ranges", () => {
  const events = [
    event("range", { lesson: "1", lesson_end: "3" }),
    event("range ends before", { lesson: "0", lesson_end: "1" }),
    event("named teacher", {
      category: "teacher_absence",
      teacher: " JAN  KOWALSKI ",
    }),
    event("other teacher", {
      category: "teacher_absence",
      teacher: "Anna Nowak",
      lesson: "2",
    }),
    event("unknown teacher", { category: "teacher_absence" }),
  ];
  expect(eventsForLesson(events, lesson).map(({ id }) => id)).toEqual([
    "range",
    "named teacher",
  ]);
});
