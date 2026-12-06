import {
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  List,
  NotebookPen,
  UserRoundMinus,
} from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef } from "react";
import {
  calendarDate,
  calendarDays,
  moveCalendarAnchor,
  type CalendarEvent,
  type CalendarView,
} from "./schoolCalendarModel";
import "./school-calendar.css";

type SchoolCalendarProps = {
  anchor: string;
  today: string;
  view: CalendarView;
  lang: string;
  events: readonly CalendarEvent[];
  loading?: boolean;
  labels: {
    week: string;
    month: string;
    previous: string;
    next: string;
    today: string;
    empty: string;
    emptyDay: string;
    events: string;
    lesson: string;
    loading: string;
  };
  onAnchorChange: (day: string) => void;
  onViewChange: (view: CalendarView) => void;
  onOpenEvent: (event: CalendarEvent) => void;
};

const categoryIcons = {
  test: ClipboardList,
  quiz: NotebookPen,
  homework: BookOpen,
  teacher_absence: UserRoundMinus,
  other: CalendarDays,
};

function EventRow({
  event,
  lessonLabel,
  onOpen,
}: {
  event: CalendarEvent;
  lessonLabel: string;
  onOpen: (event: CalendarEvent) => void;
}) {
  const metaId = useId();
  const Icon = categoryIcons[event.category] ?? CalendarDays;
  const slot =
    event.lesson &&
    (event.lesson_end && event.lesson_end !== event.lesson
      ? event.lesson + "–" + event.lesson_end
      : event.lesson);
  const when = event.start
    ? [event.start, event.end].filter(Boolean).join("–")
    : slot && lessonLabel + " " + slot;
  const meta = [
    when,
    event.subject ||
      event.teacher ||
      (event.kind !== event.title && event.kind),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      type="button"
      className={`school-calendar-event calendar-category-${event.category}`}
      aria-label={event.title}
      aria-describedby={meta ? metaId : undefined}
      onClick={() => onOpen(event)}
    >
      <span className="calendar-event-icon">
        <Icon size={19} aria-hidden="true" />
      </span>
      <span className="calendar-event-copy">
        <strong>{event.title}</strong>
        {meta && <span id={metaId}>{meta}</span>}
      </span>
      <ChevronRight
        className="calendar-event-chevron"
        size={16}
        aria-hidden="true"
      />
    </button>
  );
}

export function SchoolCalendar({
  anchor,
  today,
  view,
  lang,
  events,
  loading,
  labels,
  onAnchorChange,
  onViewChange,
  onOpenEvent,
}: SchoolCalendarProps) {
  const days = useMemo(() => calendarDays(anchor, view), [anchor, view]);
  const dates = useMemo(() => {
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang, {
        ...options,
        timeZone: "UTC",
      });
    return {
      month: format({ month: "long", year: "numeric" }),
      range: format({ day: "numeric", month: "short", year: "numeric" }),
      shortDay: format({ weekday: "short" }),
      longDay: format({ dateStyle: "full" }),
      weekday: format({ weekday: "long" }),
      shortDate: format({ day: "numeric", month: "long" }),
    };
  }, [lang]);
  const byDay = useMemo(() => {
    const items = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const date = event.date.slice(0, 10);
      let day = items.get(date);
      if (!day) {
        day = [];
        items.set(date, day);
      }
      day.push(event);
    }
    for (const day of items.values()) {
      day.sort(
        (a, b) =>
          (a.start ?? "").localeCompare(b.start ?? "") ||
          a.title.localeCompare(b.title, lang),
      );
    }
    return items;
  }, [events, lang]);
  const period =
    view === "month"
      ? dates.month.format(calendarDate(anchor))
      : dates.range.formatRange(
          calendarDate(days[0]),
          calendarDate(days[days.length - 1]),
        );

  const monthly = view === "month";
  const agendaDays = monthly ? [anchor] : days.filter((day) => byDay.has(day));
  const selectedButton = useRef<HTMLButtonElement>(null);
  const focusNewDay = useRef(false);
  useLayoutEffect(() => {
    if (focusNewDay.current) {
      selectedButton.current?.focus({ preventScroll: true });
      focusNewDay.current = false;
    }
  }, [anchor]);

  function handleDayKey(event: React.KeyboardEvent, day: string) {
    const weekday = days.indexOf(day) % 7;
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekday,
      End: 6 - weekday,
    };
    const delta = offsets[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    if (!delta) return;
    const date = calendarDate(day);
    date.setUTCDate(date.getUTCDate() + delta);
    focusNewDay.current = true;
    onAnchorChange(date.toISOString().slice(0, 10));
  }

  return (
    <section
      className={`school-calendar school-calendar-${view}`}
      aria-labelledby="school-calendar-period"
      lang={lang}
    >
      <div className="card school-calendar-controls">
        <div className="school-calendar-navigation">
          <h2 id="school-calendar-period" aria-live="polite">
            {period}
          </h2>
          <div className="school-calendar-arrows">
            <button
              type="button"
              aria-label={labels.previous}
              onClick={() =>
                onAnchorChange(moveCalendarAnchor(anchor, view, -1))
              }
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={labels.next}
              onClick={() =>
                onAnchorChange(moveCalendarAnchor(anchor, view, 1))
              }
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="school-calendar-toolbar">
          <div
            className="school-calendar-view"
            role="group"
            aria-label={labels.week + " / " + labels.month}
          >
            {(["week", "month"] as const).map((value) => {
              const Icon = value === "week" ? List : CalendarDays;
              return (
                <button
                  type="button"
                  key={value}
                  aria-pressed={view === value}
                  onClick={() => onViewChange(value)}
                >
                  <Icon size={16} aria-hidden="true" />
                  {labels[value]}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="school-calendar-today"
            onClick={() => onAnchorChange(today)}
          >
            {labels.today}
          </button>
        </div>
        {monthly && (
          <div className="school-calendar-month-picker">
            <div className="school-calendar-weekdays" aria-hidden="true">
              {days.slice(0, 7).map((day) => (
                <span key={day}>
                  {dates.shortDay.format(calendarDate(day))}
                </span>
              ))}
            </div>
            <div
              className="school-calendar-grid-month"
              role="group"
              aria-label={period}
            >
              {days.map((day) => {
                const date = calendarDate(day);
                const items = byDay.get(day) ?? [];
                const categories = [
                  ...new Set(items.map((item) => item.category)),
                ].slice(0, 3);
                const selected = day === anchor;
                return (
                  <button
                    type="button"
                    key={day}
                    ref={selected ? selectedButton : undefined}
                    tabIndex={selected ? 0 : -1}
                    className={
                      "school-calendar-day" +
                      (day.slice(0, 7) !== anchor.slice(0, 7) ? " outside" : "")
                    }
                    aria-pressed={selected}
                    aria-current={day === today ? "date" : undefined}
                    aria-label={
                      dates.longDay.format(date) +
                      (items.length
                        ? `, ${labels.events}: ${items.length}`
                        : "")
                    }
                    onKeyDown={(event) => handleDayKey(event, day)}
                    onClick={() => onAnchorChange(day)}
                  >
                    <time dateTime={day}>{date.getUTCDate()}</time>
                    <span className="calendar-day-dots" aria-hidden="true">
                      {categories.map((category) => (
                        <i
                          key={category}
                          className={`calendar-category-${category}`}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div className="school-calendar-agenda" aria-busy={loading || undefined}>
        {agendaDays.map((day) => {
          const date = calendarDate(day);
          const items = byDay.get(day) ?? [];
          return (
            <section key={day} aria-label={dates.longDay.format(date)}>
              <h3 className="calendar-agenda-date">
                <time dateTime={day}>
                  <strong>{dates.weekday.format(date)}</strong>{" "}
                  {dates.shortDate.format(date)}
                </time>
                {day === today && <span>{labels.today}</span>}
              </h3>
              {items.length > 0 ? (
                <div className="card calendar-event-list">
                  {items.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      lessonLabel={labels.lesson}
                      onOpen={onOpenEvent}
                    />
                  ))}
                </div>
              ) : (
                !loading && (
                  <p className="card school-calendar-status" role="status">
                    <CalendarCheck aria-hidden="true" size={20} />
                    {labels.emptyDay}
                  </p>
                )
              )}
            </section>
          );
        })}
        {(loading || agendaDays.length === 0) && (
          <p className="card school-calendar-status" role="status">
            <CalendarCheck aria-hidden="true" size={20} />
            {loading ? labels.loading : labels.empty}
          </p>
        )}
      </div>
    </section>
  );
}
