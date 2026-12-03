import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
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
    loading: string;
  };
  onAnchorChange: (day: string) => void;
  onViewChange: (view: CalendarView) => void;
  onOpenEvent: (event: CalendarEvent) => void;
};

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
      new Intl.DateTimeFormat(lang, { ...options, timeZone: "UTC" });
    return {
      month: format({ month: "long", year: "numeric" }),
      range: format({ day: "numeric", month: "short", year: "numeric" }),
      shortDay: format({ weekday: "short" }),
      longDay: format({ dateStyle: "full" }),
      day: format({ day: "numeric" }),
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

  return (
    <section
      className="card school-calendar"
      aria-labelledby="school-calendar-period"
      lang={lang}
    >
      <div className="school-calendar-toolbar">
        <div
          className="segmented school-calendar-view"
          role="group"
          aria-label={labels.month + " / " + labels.week}
        >
          {(["week", "month"] as const).map((value) => (
            <button
              type="button"
              key={value}
              className={view === value ? "active" : ""}
              aria-pressed={view === value}
              onClick={() => onViewChange(value)}
            >
              {labels[value]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="secondary school-calendar-today"
          onClick={() => onAnchorChange(today)}
        >
          {labels.today}
        </button>
      </div>
      <div className="school-calendar-navigation">
        <button
          type="button"
          aria-label={labels.previous}
          onClick={() => onAnchorChange(moveCalendarAnchor(anchor, view, -1))}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <h2 id="school-calendar-period" aria-live="polite">
          {period}
        </h2>
        <button
          type="button"
          aria-label={labels.next}
          onClick={() => onAnchorChange(moveCalendarAnchor(anchor, view, 1))}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="school-calendar-weekdays" aria-hidden="true">
        {days.slice(0, 7).map((day) => (
          <span key={day}>{dates.shortDay.format(calendarDate(day))}</span>
        ))}
      </div>
      <div
        className={"school-calendar-grid school-calendar-grid-" + view}
        aria-busy={loading || undefined}
      >
        {days.map((day) => {
          const date = calendarDate(day);
          const isToday = day === today;
          const outside =
            view === "month" && day.slice(0, 7) !== anchor.slice(0, 7);
          return (
            <div
              className={"school-calendar-day" + (outside ? " outside" : "")}
              key={day}
              role="group"
              aria-label={dates.longDay.format(date)}
            >
              <time
                className="school-calendar-day-number"
                dateTime={day}
                aria-current={isToday ? "date" : undefined}
              >
                {dates.day.format(date)}
              </time>
              {byDay.get(day)?.map((event) => (
                <button
                  type="button"
                  key={event.id}
                  className={
                    "school-calendar-event calendar-category-" + event.category
                  }
                  title={
                    event.kind && event.kind !== event.title
                      ? event.kind + ": " + event.title
                      : event.title
                  }
                  onClick={() => onOpenEvent(event)}
                >
                  <span>{event.title}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
      {(loading || !days.some((day) => byDay.has(day))) && (
        <p className="muted school-calendar-status" role="status">
          {loading ? labels.loading : labels.empty}
        </p>
      )}
    </section>
  );
}
