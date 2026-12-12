import { describe, it, expect } from "vitest";
import {
  band,
  attendanceDays,
  attendanceType,
  attendanceSummary,
  type Attendance,
  RequestGate,
  keyFor,
  gradeKeys,
  gradeStacks,
  mergeArchive,
  gradesThisWeek,
  lessonCards,
  type Grade,
  type Lesson,
} from "./model";
import { en, pl } from "./i18n";
describe("grade boundaries", () => {
  it.each([
    ["2+", "low"],
    ["3−", "middle"],
    ["4+", "middle"],
    ["5−", "middle"],
    ["5", "high"],
    ["6", "excellent"],
    ["0", "neutral"],
    ["np", "neutral"],
  ])("%s is %s", (value, color) => expect(band(value)).toBe(color));
});
it("matches any attendance type but retains the entire day", () => {
  const items = [
    {
      date: "2026-11-09",
      lesson: "1",
      subject: "Fiction",
      kind: "Nieobecność usprawiedliwiona",
      present: false,
    },
    {
      date: "2026-11-09",
      lesson: "2",
      subject: "Fiction",
      kind: "Obecność",
      present: true,
    },
  ];
  expect(attendanceDays(items, [2])[0][1]).toHaveLength(2);
  expect(attendanceDays(items, [])).toEqual([]);
});
const entry = (subject: string, kind: string, present: boolean | null = null): Attendance =>
  ({ date: "2026-11-09", lesson: "1", subject, kind, present });

it("recognizes compact and alternate attendance statuses before generic presence", () => {
  expect(attendanceType(entry("A", " NU. ", true))).toBe(2);
  expect(attendanceType(entry("A", "U"))).toBe(2);
  expect(attendanceType(entry("A", "zw.", true))).toBe(3);
  expect(attendanceType(entry("A", "Nieobecność nie usprawiedliwiona"))).toBe(1);
  expect(attendanceType(entry("A", "Excused"))).toBe(2);
  expect(attendanceType(entry("A", "Typ #55", false))).toBe(5);
  expect(attendanceDays([entry("A", "ZW."), entry("A", "NU.")], [2, 3])).toHaveLength(1);
});

it("counts recorded lessons together and supports exactly two subject orders", () => {
  const rows = [
    entry("Math", "NU"), entry("Math", "N"), entry("Math", "S"),
    entry("Math", "ZW."), entry("Art", "O"), entry("Art", "nieznany"),
    entry("Music", "Z"), entry("—", "O"),
  ];
  const initial = attendanceSummary(rows, "default");
  expect(initial.overall).toEqual({ present: 3, total: 5, percent: 60 });
  expect(initial.subjects.map((row) => [row.subject, row.percent])).toEqual([
    ["Math", 100 / 3], ["Art", 100], ["Music", null],
  ]);
  expect(attendanceSummary(rows, "highest").subjects.map((row) => row.subject))
    .toEqual(["Art", "Math", "Music"]);
  expect(attendanceSummary([], "default").overall.percent).toBeNull();
});

it("rejects stale responses across requests and accounts", () => {
  const g = new RequestGate();
  const old = g.begin("Grades");
  const current = g.begin("Grades");
  expect(old()).toBe(false);
  expect(current()).toBe(true);
  g.reset();
  expect(current()).toBe(false);
  expect(g.begin("Grades")()).toBe(true);
});
it("partitions week and page caches", () => {
  expect(keyFor("Timetable", "2026-11-09", 1)).not.toBe(
    keyFor("Timetable", "2026-11-16", 1),
  );
  expect(keyFor("Messages", "", 1)).not.toBe(keyFor("Messages", "", 2));
});
it("pairs replacements and explicit substitutions while preserving ambiguous parallel lessons", () => {
  const lesson: Lesson = {
    date: "2026-11-17",
    number: "2",
    from: "09:00",
    to: "09:45",
    subject: "Physics",
    teacher: "New teacher",
    room: "B-201",
    canceled: false,
    substitution: false,
    note: "",
  };
  const canceled = { ...lesson, canceled: true, subject: "Math" };
  const parallel = { ...lesson, subject: "German" };
  const substitution = { ...lesson, substitution: true, original: canceled };
  expect(lessonCards([lesson, canceled])).toEqual([
    { lesson, previous: canceled, change: "replacement" },
  ]);
  expect(lessonCards([canceled, substitution])).toMatchObject([
    {
      lesson: substitution,
      previous: { subject: "Math" },
      change: "substitution",
    },
  ]);
  const cachedSubstitution = { ...lesson, substitution: true };
  expect(lessonCards([canceled, cachedSubstitution])).toEqual([
    { lesson: cachedSubstitution, previous: canceled, change: "substitution" },
  ]);
  const movedLesson = {
    ...substitution,
    original: { ...lesson, number: "1", from: "08:00", to: "08:45" },
  };
  expect(lessonCards([canceled, movedLesson])).toEqual([
    { lesson: movedLesson, previous: canceled, change: "replacement" },
  ]);
  expect(lessonCards([lesson, parallel, canceled])).toEqual(
    [lesson, parallel, canceled].map((entry) => ({ lesson: entry })),
  );
  expect(lessonCards([canceled, { ...lesson, from: "10:00" }])).toHaveLength(2);
  expect(lessonCards([{ ...lesson, substitution: true }])).toHaveLength(1);
});
it("has identical translation keys", () =>
  expect(Object.keys(en).sort()).toEqual(Object.keys(pl).sort()));
it("keeps duplicate grade identities aligned with Android, including mixed stable IDs", () => {
  const grade: Grade = {
    subject: "Math / A",
    value: "5",
    category: "Test",
    date: "2026-11-17",
    teacher: "Teacher",
    semester: "1",
    numeric: 5,
    weight: 1,
    counts: true,
  };
  const base = JSON.stringify([
    grade.subject,
    grade.value,
    grade.category,
    grade.date,
    grade.teacher,
    grade.semester,
  ]);
  expect(gradeKeys([{ ...grade, id: "1" }, grade, { ...grade }])).toEqual([
    "id:1",
    base + "#1",
    base + "#2",
  ]);
});
it("never rolls back newer cached grades or new-grade markers after an older sync", () => {
  const latest = {
    snapshots: { Grades: { payload: {}, updated: "2026-11-17T12:00:00Z" } },
    details: {},
    activity: {
      newGradeIds: ["id:2"],
      baselineReady: true,
      updated: "2026-11-17T12:00:00Z",
    },
  };
  const stale = {
    snapshots: { Grades: { payload: {}, updated: "2026-11-17T11:00:00Z" } },
    details: {},
    activity: {
      newGradeIds: [],
      baselineReady: true,
      updated: "2026-11-17T11:00:00Z",
    },
  };
  expect(mergeArchive(latest, stale)).toEqual(latest);
});
describe("grades dated in the current school week", () => {
  const grade = (date: string): Grade => ({
    subject: "Math",
    value: "5",
    category: "Test",
    date,
    teacher: "Teacher",
    semester: "1",
    numeric: 5,
    counts: true,
    weight: 1,
  });
  it("includes Monday through Sunday, rather than the last seven days", () => {
    const items = [
      "2026-11-15",
      "2026-11-16",
      "2026-11-20",
      "2026-11-22",
      "2026-11-23",
    ].map(grade);
    expect(
      gradesThisWeek(items, new Date("2026-11-20T12:00:00Z")).map(
        (g) => g.date,
      ),
    ).toEqual(["2026-11-16", "2026-11-20", "2026-11-22"]);
  });
  it.each([
    ["2026-11-15T22:59:59Z", ["2026-11-15"]],
    ["2026-11-15T23:00:00Z", ["2026-11-16"]],
    ["2026-07-05T21:59:59Z", ["2026-07-05"]],
    ["2026-07-05T22:00:00Z", ["2026-07-06"]],
  ])("uses Warsaw's Monday boundary at %s", (now, expected) => {
    const items = ["2026-11-15", "2026-11-16", "2026-07-05", "2026-07-06"].map(
      grade,
    );
    expect(gradesThisWeek(items, new Date(now)).map((g) => g.date)).toEqual(
      expected,
    );
  });
  it("keeps one school week across the year boundary", () => {
    const items = [
      "2025-12-28",
      "2025-12-29",
      "2026-01-01",
      "2026-01-04",
      "2026-01-05",
    ].map(grade);
    expect(
      gradesThisWeek(items, new Date("2026-01-01T12:00:00Z")).map(
        (g) => g.date,
      ),
    ).toEqual(["2025-12-29", "2026-01-01", "2026-01-04"]);
  });
  it("excludes missing, malformed, and impossible grade dates", () => {
    const items = [
      "",
      "not a date",
      "2026-02-30",
      "2026-02-29",
      "2026-2-23",
      "2026-02-23junk",
      "2026-02-23",
      "2026-03-01",
    ].map(grade);
    expect(
      gradesThisWeek(items, new Date("2026-02-25T12:00:00Z")).map(
        (g) => g.date,
      ),
    ).toEqual(["2026-02-23", "2026-03-01"]);
  });
});

it("keeps the explicit school status when the exported label also says absence", () => {
  expect(attendanceType(entry("A", "Nieobecno\u015b\u0107 (NU)", false))).toBe(2);
  expect(attendanceType(entry("A", "Nieobecno\u015b\u0107 (usp.)", false))).toBe(2);
  expect(attendanceType(entry("A", "Nieobecno\u015b\u0107 (Z)", false))).toBe(3);
  expect(attendanceType(entry("A", "Nieobecno\u015b\u0107 (zw.)", false))).toBe(3);
  expect(attendanceType(entry("A", "Nieobecno\u015b\u0107 (nieusp.)", false))).toBe(1);
  expect(attendanceType(entry("A", "N", false))).toBe(1);
});

it("classifies Librus abbreviated attendance labels from live data", () => {
  expect(attendanceType(entry("A", "Nieobecno\u015b\u0107 uspr.", false))).toBe(2);
  expect(attendanceType(entry("A", "Nieobecno\u015b\u0107 (uspr.)", false))).toBe(2);
  expect(attendanceType(entry("A", "Nieobecno\u015b\u0107 nieuspr.", false))).toBe(1);
});

describe("grade corrections", () => {
  const original: Grade = {
    id: "a",
    subject: "Math",
    semester: "1",
    value: "2",
    category: "Quiz",
    teacher: "Teacher",
    date: "2026-11-10",
    numeric: 2,
    counts: true,
    weight: 1,
  };
  const retry = { ...original, id: "b", previous_id: "a", value: "3" };
  const latest = { ...retry, id: "c", previous_id: "b", value: "5" };

  it("orders multiple corrections by link regardless of response order", () => {
    const rows = [retry, latest, original];
    expect(gradeStacks(rows, rows)).toEqual([
      { grade: latest, history: [original, retry, latest] },
    ]);
  });

  it("keeps missing, unrelated and cyclic grades visible separately", () => {
    const rows = [
      retry,
      { ...original, previous_id: "b" },
      { ...latest, subject: "Music" },
      { ...latest, id: "d", previous_id: "missing" },
    ];
    expect(gradeStacks(rows, rows)).toEqual(
      rows.map((grade) => ({ grade, history: [grade] })),
    );
  });
});
