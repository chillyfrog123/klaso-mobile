import type { CalendarEvent } from "./schoolCalendarModel";

export type Tab =
  "Timetable" | "Grades" | "Attendance" | "Messages" | "Profile";
export type Section = Exclude<Tab, "Profile"> | "Notices" | "Calendar";
export type Grade = {
  previous_id?: string;
  id?: string;
  subject: string;
  value: string;
  category: string;
  date: string;
  teacher: string;
  semester: string;
  numeric: number | null;
  counts: boolean;
  weight: number | null;
};
export type Behaviour = {
  value: string;
  description: string;
  semester: string;
  date: string;
};
export type Pair = [number | null, number | null];
export type Grades = {
  items: Grade[];
  behaviour: Behaviour[];
  behaviour_error: string | null;
  summaries: { overall: Pair; subjects: Record<string, Pair> }[];
};
export type Attendance = {
  date: string;
  lesson: string;
  subject: string;
  kind: string;
  present: boolean | null;
};
export type Lesson = {
  date: string;
  number: string;
  subject: string;
  teacher: string;
  room: string;
  from: string;
  to: string;
  canceled: boolean;
  substitution: boolean;
  note: string;
  original?: Pick<
    Lesson,
    "date" | "number" | "subject" | "teacher" | "room" | "from" | "to"
  >;
};

export function lessonCards(lessons: Lesson[]) {
  const slots = new Map<string, Lesson[]>();
  for (const lesson of lessons) {
    const key = JSON.stringify([lesson.date, lesson.number]);
    const slot = slots.get(key) ?? [];
    slot.push(lesson);
    slots.set(key, slot);
  }

  const paired = new Set<Lesson>();
  const cards = lessons.map((lesson) => {
    if (lesson.canceled) return { lesson };
    const { original } = lesson;
    const sameTime = (other: Pick<Lesson, "from" | "to">) =>
      (!lesson.from || !other.from || lesson.from === other.from) &&
      (!lesson.to || !other.to || lesson.to === other.to);
    const originalInSlot =
      original &&
      original.date === lesson.date &&
      original.number === lesson.number &&
      sameTime(original);
    const slot = slots.get(JSON.stringify([lesson.date, lesson.number]));
    // Without an explicit link, don't pair lessons in a slot with parallel entries.
    const canceled =
      slot?.length === 2
        ? slot.find(
            (other) =>
              other.canceled &&
              sameTime(other) &&
              (!originalInSlot ||
                ((!original.subject || original.subject === other.subject) &&
                  (!original.teacher || original.teacher === other.teacher))),
          )
        : undefined;
    if (canceled) paired.add(canceled);
    if (canceled && (!original || !originalInSlot)) {
      const change =
        lesson.substitution && !original ? "substitution" : "replacement";
      return { lesson, previous: canceled, change };
    }
    if (original) {
      const previous: Lesson = {
        ...original,
        canceled: false,
        substitution: false,
        note: canceled?.note ?? "",
      };
      if (canceled) {
        previous.subject ||= canceled.subject;
        previous.teacher ||= canceled.teacher;
        previous.room =
          original.room && original.room !== "—"
            ? original.room
            : canceled.room;
      }
      return { lesson, previous, change: "substitution" as const };
    }
    return { lesson };
  });
  return cards.filter(({ lesson }) => !paired.has(lesson));
}

const schoolClockFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function timetableClock(now = new Date()) {
  const { year, month, day, hour, minute } = Object.fromEntries(
    schoolClockFormat.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  const date = `${year}-${month}-${day}`;
  return {
    date,
    dayIndex: (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7,
    time: `${hour}:${minute}`,
    minutes: Number(hour) * 60 + Number(minute),
  };
}

function lessonMinutes(time: string) {
  const match = /^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?$/.exec(time.trim());
  if (!match || Number(match[1]) >= 24) return NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function timetableMarker(
  rows: ReturnType<typeof lessonCards>,
  minutes: number,
) {
  const slots = rows.flatMap(({ lesson }, index) => {
    const start = lessonMinutes(lesson.from);
    const end = lessonMinutes(lesson.to);
    return start < end ? [{ index, start, end, canceled: lesson.canceled }] : [];
  });
  const current = slots.filter(
    ({ start, end }) => start <= minutes && minutes < end,
  );
  const slot = current.find(({ canceled }) => !canceled) ?? current[0];
  if (slot) {
    const progress = (minutes - slot.start) / (slot.end - slot.start);
    return { index: slot.index, top: `${progress * 100}%` };
  }
  const next = slots.find(({ start }) => minutes < start);
  if (next && slots.some(({ end }) => end <= minutes)) {
    return { index: next.index, top: "calc(var(--lesson-gap) / -2)" };
  }
  return null;
}

export type Message = {
  id: string;
  title: string;
  sender: string;
  content: string;
  date: string;
  unread: boolean;
  attachments: string[];
  attachmentIds?: string[];
  has_files: boolean;
};
export type Notice = {
  id: string;
  title: string;
  content: string;
  date: string;
  until: string;
  author: string;
  unread: boolean;
};
export type Payload = {
  Grades?: Grades;
  Attendance?: Attendance[];
  Timetable?: Lesson[];
  Calendar?: CalendarEvent[];
  Messages?: { items: Message[]; total: number };
  Notices?: Notice[];
};
export type Activity = {
  newGradeIds: string[];
  baselineReady: boolean;
  since?: string;
  updated?: string;
};
export type Snapshot = {
  payload: Payload;
  updated: string;
  activity?: Activity;
};
export type Archive = {
  snapshots: Record<string, Snapshot>;
  details: Record<string, Message>;
  activity?: Activity;
};
export type Account = {
  owner: string;
  session: boolean;
  remembered: boolean;
  authenticated?: boolean;
};
export const emptyArchive = (): Archive => ({ snapshots: {}, details: {} });
// Resolve history before applying date/activity filters so an older mark
// remains available in the details of a newly received correction.
export function gradeStacks(semester: Grade[], visible: Grade[]) {
  const byId = new Map(semester.filter((g) => g.id).map((g) => [g.id, g]));
  const covered = new Set<Grade>();
  const stacks = visible.map((grade) => {
    const history = [grade];
    let current = grade;
    while (current.previous_id) {
      const previous = byId.get(current.previous_id);
      if (
        !previous ||
        previous.subject !== grade.subject ||
        previous.semester !== grade.semester
      )
        break;
      if (history.includes(previous)) return { grade, history: [grade] };
      history.unshift(previous);
      current = previous;
    }
    for (const old of history.slice(0, -1)) covered.add(old);
    return { grade, history };
  });
  return stacks.filter(({ grade }) => !covered.has(grade));
}

// Keep this fallback identical to SchoolChanges.gradeKeys on Android. Occurrence
// indices retain identical grades when older servers omit their stable IDs.
export function gradeKeys(items: Grade[]) {
  const occurrences = new Map<string, number>();
  return items.map((grade) => {
    const base = JSON.stringify([
      grade.subject,
      grade.value,
      grade.category,
      grade.date,
      grade.teacher,
      grade.semester,
    ]);
    const count = occurrences.get(base) ?? 0;
    occurrences.set(base, count + 1);
    return grade.id ? "id:" + grade.id : base + "#" + count;
  });
}
export function mergeArchive(previous: Archive, incoming: Archive): Archive {
  const snapshots = { ...previous.snapshots };
  for (const [key, snapshot] of Object.entries(incoming.snapshots)) {
    if (!snapshots[key] || snapshot.updated >= snapshots[key].updated)
      snapshots[key] = snapshot;
  }
  const activity =
    !previous.activity ||
    (incoming.activity?.updated ?? incoming.snapshots.Grades?.updated ?? "") >=
      (previous.activity.updated ?? previous.snapshots.Grades?.updated ?? "")
      ? (incoming.activity ?? previous.activity)
      : previous.activity;
  return {
    snapshots,
    details: { ...previous.details, ...incoming.details },
    activity,
  };
}
export function keyFor(section: Section, week: string, page: number) {
  return section === "Timetable" || section === "Calendar"
    ? `${section}:${week}`
    : section === "Messages"
      ? `${section}:${page}`
      : section;
}
export function monday(date = new Date()) {
  const d = new Date(
    date.toLocaleString("en-US", { timeZone: "Europe/Warsaw" }),
  );
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDate(d);
}
export function localDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function addDays(date: string, n: number) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + n);
  return localDate(d);
}
export function gradesThisWeek(items: Grade[], now = new Date()) {
  const start = monday(now);
  const end = addDays(start, 7);
  return items.filter(({ date }) => {
    // Librus Grade.Date is a school calendar date, not an addition timestamp.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const parsed = new Date(date + "T00:00:00Z");
    return (
      !isNaN(+parsed) &&
      parsed.toISOString().slice(0, 10) === date &&
      date >= start &&
      date < end
    );
  });
}
export function band(value: string) {
  const match = value
    .trim()
    .replace("−", "-")
    .match(/^([1-6])([+-]?)$/);
  if (!match) return "neutral";
  const n =
    Number(match[1]) + (match[2] === "+" ? 0.5 : match[2] === "-" ? -0.25 : 0);
  return n >= 6 ? "excellent" : n >= 5 ? "high" : n >= 2.75 ? "middle" : "low";
}
export function attendanceType(a: Attendance) {
  const name = a.kind
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("ł", "l")
    .trim();
  const compact = name.replace(/[^a-z0-9]/g, "");
  if (name.includes("spozn") || ["s", "late", "tardy"].includes(compact)) return 4;
  // Preserve an explicit school code at the end of a generic absence label.
  const suffix = compact.includes("nieobecn") ? name.match(/(?:^|[^a-z0-9])([a-z]+)\.?\s*[\])]?$/)?.[1] : undefined;
  const code = suffix ?? compact;
  if (name.includes("zwoln") || ["z", "zw", "released", "exempt", "exempted"].includes(code)) return 3;
  if (compact.includes("nieuspraw") || compact.includes("unexcused") || ["nieusp", "nieuspr"].includes(code)) return 1;
  if (name.includes("uspraw") || ["nu", "u", "usp", "uspr", "ea", "excused", "excusedabsence", "absenceexcused"].includes(code)) return 2;
  if (name.includes("nieobecn") || ["n", "a", "absent", "absence"].includes(compact)) return 1;
  if (name.includes("obecn") || ["o", "p", "present"].includes(compact) || a.present === true) return 0;
  return 5;
}

export type AttendanceOrder = "default" | "highest";
type AttendanceCounts = { present: number; total: number };

export function attendanceSummary(items: Attendance[], order: AttendanceOrder) {
  const overall: AttendanceCounts = { present: 0, total: 0 };
  const perSubject = new Map<string, AttendanceCounts>();
  for (const item of items) {
    const subject = item.subject.trim();
    const counts = subject && !/^[-–—]+$/.test(subject)
      ? perSubject.get(subject) ?? { present: 0, total: 0 }
      : undefined;
    if (counts) perSubject.set(subject, counts);
    const type = attendanceType(item);
    if (type === 3 || type === 5) continue;
    const attended = type === 0 || type === 4 ? 1 : 0;
    overall.total++;
    overall.present += attended;
    if (counts) {
      counts.total++;
      counts.present += attended;
    }
  }
  const percentage = (counts: AttendanceCounts) => ({
    ...counts,
    percent: counts.total ? (100 * counts.present) / counts.total : null,
  });
  const subjects = Array.from(perSubject, ([subject, counts]) => ({
    subject,
    ...percentage(counts),
  }));
  if (order === "highest") {
    subjects.sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
  }
  return { overall: percentage(overall), subjects };
}

export function attendanceDays(items: Attendance[], selected: number[]) {
  const days: Record<string, Attendance[]> = {};
  for (const a of items) (days[a.date.slice(0, 10)] ??= []).push(a);
  return Object.entries(days)
    .filter(([, rows]) =>
      rows.some((a) => selected.includes(attendanceType(a))),
    )
    .sort(([a], [b]) => b.localeCompare(a));
}
export class RequestGate {
  private generation = 0;
  private tickets = new Map<string, number>();
  reset() {
    this.generation++;
    this.tickets.clear();
  }
  begin(key: string) {
    const epoch = this.generation;
    const ticket = (this.tickets.get(key) ?? 0) + 1;
    this.tickets.set(key, ticket);
    return () => epoch === this.generation && this.tickets.get(key) === ticket;
  }
}
