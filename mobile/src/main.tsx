import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { App as NativeApp } from "@capacitor/app";
import {
  CalendarDays,
  CalendarRange,
  GraduationCap,
  CheckCheck,
  Mail,
  UserRound,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ArrowUpRight,
  ShieldCheck,
  Search,
  X,
  Paperclip,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  SlidersHorizontal,
  Settings,
  CircleAlert,
  LogOut,
  Sparkles,
  Check,
  WifiOff,
} from "lucide-react";
import { en, pl, type Label } from "./i18n";
import {
  bridge,
  native,
  official,
  openGithub,
  errorCode,
  demoData,
} from "./bridge";
import {
  type Tab,
  type Section,
  type Grade,
  type Attendance,
  type Lesson,
  type Message,
  type Archive,
  type Account,
  type Pair,
  emptyArchive,
  monday,
  addDays,
  keyFor,
  lessonCards,
  timetableClock,
  timetableMarker,
  band,
  attendanceDays,
  attendanceType,
  attendanceSummary,
  type AttendanceOrder,
  RequestGate,
  gradeKeys,
  gradeStacks,
  gradesThisWeek,
  mergeArchive,
} from "./model";
import { SchoolSettings, useSchoolMonitor } from "./SchoolMonitor";
import { Choice } from "./Choice";
import { SchoolCalendar } from "./SchoolCalendar";
import { calendarMonths, eventsForLesson, type CalendarEvent, type CalendarView } from "./schoolCalendarModel";
import { useSchoolCalendar } from "./useSchoolCalendar";
import { TextSelection, dismissTextSelection } from "./TextSelection";
import {
  UpdateSettings,
  UpdatePrompt,
  UpdateNotice,
  useUpdates,
} from "./Updates";
import "./styles.css";
import "./material.css";
import "./updates.css";
import "./calendar-integration.css";
import { applyPlatformDesign } from "./design";
applyPlatformDesign();
const tabs: Tab[] = [
  "Timetable",
  "Grades",
  "Attendance",
  "Messages",
  "Profile",
];
const icons = {
  Timetable: CalendarDays,
  Grades: GraduationCap,
  Attendance: CheckCheck,
  Messages: Mail,
  Profile: UserRound,
};
const calendarCategories = {
  test: "calendarTest",
  quiz: "calendarQuiz",
  homework: "calendarHomework",
  teacher_absence: "calendarTeacherAbsence",
  other: "calendarOther",
} satisfies Record<CalendarEvent["category"], Label>;
const calendarCategoryKeys = Object.keys(calendarCategories) as CalendarEvent["category"][];

const accents = ["Cobalt", "Emerald", "Violet", "Amber"] as const;
function preference(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function RefreshButton({
  updated,
  busy,
  lang,
  t,
  onRefresh,
}: {
  updated?: string;
  busy: boolean;
  lang: string;
  t: (key: Label) => string;
  onRefresh: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const refreshed = new Date(updated ?? "");
  const age = (now - +refreshed) / 60_000;
  const freshness = !Number.isFinite(age)
    ? ""
    : age < 1
      ? "blue"
      : age < 10
        ? "green"
        : age < 1440
          ? "yellow"
          : age <= 10080
            ? "red"
            : "stale";
  const locale = lang === "pl" ? "pl-PL" : "en-GB";
  const refreshDay = new Intl.DateTimeFormat(locale, { dateStyle: "short" });
  const refreshLabel =
    freshness &&
    (refreshDay.format(refreshed) === refreshDay.format(now)
      ? new Intl.DateTimeFormat(locale, {
          hour: "2-digit",
          minute: "2-digit",
        }).format(refreshed)
      : refreshDay.format(refreshed));
  return (
    <button
      className={"refresh glass " + (busy ? "spinning" : "")}
      data-freshness={freshness}
      title={
        refreshLabel ? t("updated") + " · " + refreshLabel : t("notUpdated")
      }
      disabled={busy}
      aria-label={t("refresh")}
      onClick={onRefresh}
    >
      <RefreshCw size={refreshLabel ? 16 : 20} />
      {refreshLabel && <small aria-hidden="true">{refreshLabel}</small>}
    </button>
  );
}
function App() {
  const updates = useUpdates();
  const [lang, setLang] = useState(preference("language", "en"));
  const [mode, setMode] = useState(preference("theme", "system"));
  const [savedAccounts, setSavedAccounts] = useState<string[]>([]);
  const [addAccount, setAddAccount] = useState(false);
  const [about, setAbout] = useState(false);
  React.useLayoutEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () =>
      (document.documentElement.dataset.mode =
        mode === "system" ? (media.matches ? "dark" : "light") : mode);
    apply();
    localStorage.setItem("theme", mode);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [mode]);
  const [accent, setAccent] = useState(preference("accent", "Cobalt"));
  const t = (key: Label) => (lang === "pl" ? pl : en)[key];
  const [tab, setTab] = useState<Tab>("Timetable");
  const [inbox, setInbox] = useState(true);
  const [account, setAccount] = useState<Account | null>(null);
  const [archive, setArchive] = useState<Archive>(emptyArchive);
  const [demo, setDemo] = useState(false);
  const [ready, setReady] = useState(false);
  const [week, setWeek] = useState(monday());
  const [clock, setClock] = useState(timetableClock);
  const [day, setDay] = useState(clock.dayIndex);
  const [viewWeek, setViewWeek] = useState(false);
  const [calendarMode, setCalendarMode] = useState(false);
  React.useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, calendarMode]);
  const [calendarView, setCalendarView] = useState<CalendarView>("week");
  const [calendarAnchor, setCalendarAnchor] = useState(clock.date);
  const [calendarRefresh, setCalendarRefresh] = useState(0);
  const [calendarFilters, setCalendarFilters] = useState<CalendarEvent["category"][]>(() =>
    preference("timetable-event-types", calendarCategoryKeys.join(","))
      .split(",").filter((category): category is CalendarEvent["category"] =>
        calendarCategoryKeys.includes(category as CalendarEvent["category"])),
  );
  useEffect(() => {
    try { localStorage.setItem("timetable-event-types", calendarFilters.join(",")); } catch {}
  }, [calendarFilters]);
  const timetableTouch = useRef<{ id: number; x: number; y: number } | null>(
    null,
  );
  useEffect(() => {
    if (tab !== "Timetable") return;
    let timer: number;
    const update = () => {
      window.clearTimeout(timer);
      const now = new Date();
      setClock(timetableClock(now));
      timer = window.setTimeout(update, 60_000 - (now.getTime() % 60_000));
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [tab]);
  const [semester, setSemester] = useState(0);
  const [gradeView, setGradeView] = useState<
    "all" | "newSinceLogin" | "newThisWeek"
  >("all");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState([0, 1, 2, 3, 4, 5]);
  const [attendanceSubjectsOpen, setAttendanceSubjectsOpen] = useState(false);
  const [attendanceOrder, setAttendanceOrder] = useState<AttendanceOrder>("default");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Label | null>(null);
  const [detailError, setDetailError] = useState<Label | null>(null);
  const [reading, setReading] = useState<Message | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [sheet, setSheet] = useState<{
    grade?: Grade;
    history?: Grade[];
    lesson?: Lesson;
    attendance?: Attendance;
    event?: CalendarEvent;
    events?: CalendarEvent[];
    eventLesson?: Lesson;
  } | null>(null);
  const gate = useRef(new RequestGate());
  const offlineFallbackWeek = useRef<string | null>(null);
  const school = useSchoolMonitor({
    ready,
    account,
    demo,
    gate: gate.current,
    onSync: (data) => {
      setArchive((previous) => mergeArchive(previous, data.archive));
      const fallback = offlineFallbackWeek.current;
      if (
        fallback &&
        data.archive.snapshots[keyFor("Timetable", monday(), 1)]
      ) {
        setWeek((selected) => (selected === fallback ? monday() : selected));
        offlineFallbackWeek.current = null;
      }
      setAccount((previous) =>
        previous && data.account?.owner === previous.owner
          ? data.account
          : previous,
      );
    },
    onOpen: (target) => {
      setTab(target);
      setReading(null);
      setSheet(null);
      if (target === "Grades") setGradeView("newSinceLogin");
      if (target === "Messages") {
        setInbox(true);
        setPage(1);
      }
      if (target === "Timetable") {
        setCalendarMode(false);
        setWeek(monday());
        setViewWeek(true);
      }
    },
  });
  const restore = useRef<{ account: Account | null; archive: Archive } | null>(
    null,
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const attendanceFilter = useRef<HTMLDialogElement>(null);
  const calendarFilter = useRef<HTMLDialogElement>(null);
  const schoolCalendar = useSchoolCalendar({
    months: tab !== "Timetable" || !ready || (!calendarMode && !calendarFilters.length)
      ? []
      : calendarMonths(calendarMode ? calendarAnchor : week, calendarMode ? calendarView : "week"),
    archive,
    ingest: (snapshots) => setArchive((previous) => mergeArchive(previous, { snapshots, details: {} })),
    account, demo, lang, refresh: calendarRefresh, gate: gate.current,
  });
  const calendarLessonEvents = schoolCalendar.events.filter((event) => calendarFilters.includes(event.category));
  const section: Section =
    tab === "Profile"
      ? "Grades"
      : tab === "Messages" && !inbox
        ? "Notices"
        : tab;
  const cacheKey = keyFor(section, week, page);
  const visibleView = useRef("");
  visibleView.current = `${tab}:${cacheKey}`;
  const snapshot = archive.snapshots[cacheKey];
  const payload = snapshot?.payload;
  const date = (value: string, full = false, withWeekday = false) => {
    if (!value) return "—";
    const d = new Date(
      value.length === 10 ? value + "T12:00:00" : value.replace(" ", "T"),
    );
    return isNaN(+d)
      ? value
      : new Intl.DateTimeFormat(
          lang === "pl" ? "pl-PL" : "en-GB",
          full
            ? {
                day: "numeric",
                month: "long",
                year: "numeric",
                weekday: withWeekday ? "long" : undefined,
              }
            : { day: "numeric", month: "short" },
        ).format(d);
  };
  const pair = (p: Pair | undefined) =>
    `[${p?.[0]?.toFixed(2) ?? "—"}]/[${p?.[1]?.toFixed(2) ?? "—"}]`;
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.accent = accent;
    try {
      localStorage.setItem("language", lang);
      localStorage.setItem("accent", accent);
    } catch {
      /* preferences are non-sensitive */
    }
    if (native) void bridge.language({ language: lang }).catch(() => {});
  }, [lang, accent]);
  useEffect(() => {
    let active = true;
    if (native)
      bridge
        .bootstrap()
        .then((data) => {
          if (active) {
            setSavedAccounts(data.accounts ?? []);
            setAccount(data.account);
            setArchive(data.archive);
            // A cached previous week is useful offline; show its explicit dates
            // instead of an empty current week on the first launch of a new week.
            if (!data.archive.snapshots[keyFor("Timetable", monday(), 1)]) {
              const lastWeek = Object.entries(data.archive.snapshots)
                .filter(([key]) => key.startsWith("Timetable:"))
                .sort(([, a], [, b]) => b.updated.localeCompare(a.updated))[0];
              if (lastWeek) {
                offlineFallbackWeek.current = lastWeek[0].slice(
                  "Timetable:".length,
                );
                setWeek(offlineFallbackWeek.current);
              }
            }
          }
        })
        .catch(() => {
          if (active) setError("storageFailed");
        })
        .finally(() => {
          if (active) setReady(true);
        });
    else setReady(true);
    return () => {
      active = false;
    };
  }, []);
  async function refresh() {
    if (!account?.session && !demo) {
      setError("signedOut");
      return;
    }
    const valid = gate.current.begin("load:" + cacheKey);
    const view = `${tab}:${cacheKey}`;
    setBusy(true);
    setError(null);
    try {
      const result = demo
        ? {
            payload: (await demoData(week))[section],
            updated: new Date().toISOString(),
          }
        : await bridge.load({ owner: account!.owner, section, week, page });
      if (valid()) {
        if (!demo)
          setAccount(
            (previous) => previous && { ...previous, authenticated: true },
          );
        setArchive((prev) =>
          mergeArchive(prev, {
            snapshots: { [cacheKey]: result },
            details: {},
            activity: "activity" in result ? result.activity : undefined,
          }),
        );
      }
    } catch (e) {
      if (valid() && visibleView.current === view) setError(errorCode(e));
    } finally {
      if (valid() && visibleView.current === view) setBusy(false);
    }
  }
  useEffect(() => {
    setError(null);
    setBusy(false);
    setSearch("");
    setReading(null);
    setDetailError(null);
    setDetailBusy(false);
    gate.current.begin("detail");
    gate.current.begin("attendanceDetail");
    setSheet(null);
  }, [cacheKey, tab, account?.owner, demo]);
  useEffect(() => {
    setGradeView("all");
  }, [account?.owner, demo]);
  useEffect(() => {
    if (
      ready &&
      tab !== "Profile" &&
      (demo || account?.session) &&
      !archive.snapshots[cacheKey]
    )
      void refresh();
  }, [cacheKey, tab, ready, account?.owner, demo]);
  useEffect(() => {
    if (sheet && !dialog.current?.open) dialog.current?.showModal();
    if (!sheet && dialog.current?.open) dialog.current.close();
  }, [sheet]);
  const backRef = useRef<() => boolean>(() => false);
  backRef.current = () => {
    const choice = document.querySelector<HTMLDialogElement>(
      "dialog.choice[open]",
    );
    if (choice) {
      choice.close();
      return true;
    }
    if (dismissTextSelection()) return true;
    if (tab === "Profile" && about) {
      setAbout(false);
      return true;
    }
    if (sheet) {
      setSheet(null);
      return true;
    }
    if (reading) {
      setReading(null);
      gate.current.begin("detail");
      return true;
    }
    if (tab !== "Timetable") {
      setTab("Timetable");
      return true;
    }
    if (calendarMode) {
      setCalendarMode(false);
      return true;
    }
    return false;
  };
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") backRef.current();
    };
    window.addEventListener("keydown", escape);
    const listener = native
      ? NativeApp.addListener("backButton", () => {
          if (!backRef.current()) void NativeApp.minimizeApp();
        })
      : null;
    return () => {
      window.removeEventListener("keydown", escape);
      void listener?.then((l) => l.remove());
    };
  }, []);
  async function startDemo() {
    if (native) {
      try {
        await bridge.setSchoolPaused({ paused: true });
      } catch (failure) {
        setError(errorCode(failure));
        return;
      }
    }
    restore.current = { account, archive };
    gate.current.reset();
    setError(null);
    setDemo(true);
    setAccount(null);
    setArchive(emptyArchive());
    setTab("Grades");
  }
  function exitDemo() {
    if (native) void bridge.setSchoolPaused({ paused: false }).catch(() => {});
    gate.current.reset();
    setDemo(false);
    setAccount(restore.current?.account ?? null);
    setArchive(restore.current?.archive ?? emptyArchive());
    restore.current = null;
    setTab("Profile");
    setReading(null);
    setSheet(null);
    setError(null);
  }
  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!native) {
      setError("nativeOnly");
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    gate.current.reset();
    const valid = gate.current.begin("auth");
    setBusy(true);
    setError(null);
    setAccount(null);
    setArchive(emptyArchive());
    try {
      const result = await bridge.login({
        login: String(data.get("login")).trim(),
        password: String(data.get("password")),
        remember: data.get("remember") === "on",
      });
      if (valid()) {
        setSavedAccounts(result.accounts ?? []);
        setAddAccount(false);
        setAccount(result.account);
        setArchive(result.archive);
        form.reset();
        setTab("Grades");
      }
    } catch (e) {
      if (valid()) setError(errorCode(e));
    } finally {
      if (valid()) setBusy(false);
    }
  }
  async function logout() {
    gate.current.reset();
    setAccount(null);
    setArchive(emptyArchive());
    setReading(null);
    setSheet(null);
    setError(null);
    setBusy(false);
    if (native)
      try {
        await bridge.logout();
        const restored = await bridge.bootstrap();
        setSavedAccounts(restored.accounts ?? []);
      } catch {
        setError("storageFailed");
      }
  }
  async function openMessage(message: Message) {
    const valid = gate.current.begin("detail");
    setReading(archive.details[message.id] ?? message);
    setDetailError(null);
    if (demo) {
      setArchive((prev) => ({
        ...prev,
        snapshots: {
          ...prev.snapshots,
          [cacheKey]: {
            ...prev.snapshots[cacheKey],
            payload: {
              Messages: {
                ...payload!.Messages!,
                items: payload!.Messages!.items.map((m) =>
                  m.id === message.id ? { ...m, unread: false } : m,
                ),
              },
            },
          },
        },
      }));
      return;
    }
    if (!account?.session) {
      setDetailError("signedOut");
      return;
    }
    setDetailBusy(true);
    try {
      const { message: full } = await bridge.detail({
        owner: account.owner,
        id: message.id,
      });
      if (valid()) {
        setReading(full);
        setArchive((prev) => ({
          ...prev,
          details: { ...prev.details, [full.id]: full },
          snapshots: {
            ...prev.snapshots,
            [cacheKey]: {
              ...prev.snapshots[cacheKey],
              payload: {
                Messages: {
                  ...prev.snapshots[cacheKey].payload.Messages!,
                  items: prev.snapshots[cacheKey].payload.Messages!.items.map(
                    (m) => (m.id === full.id ? { ...m, unread: false } : m),
                  ),
                },
              },
            },
          },
        }));
      }
    } catch (e) {
      if (valid()) setDetailError(errorCode(e));
    } finally {
      if (valid()) setDetailBusy(false);
    }
  }
  const empty = () => (
    <div className="empty">
      <BookOpen size={34} />
      <h3>{t("empty")}</h3>
      <p>{t(account || demo ? "emptyHint" : "signInHint")}</p>
      {!account && !demo && (
        <button className="primary" onClick={() => setTab("Profile")}>
          {t("signIn")}
        </button>
      )}
    </div>
  );
  const status = (code: Label | null) =>
    code && (
      <div className="error" role="alert">
        <p>{t(code)}</p>
        {code === "verification" && (
          <button onClick={() => void official()}>
            {t("official")} <ArrowUpRight size={16} />
          </button>
        )}
      </div>
    );
  const closeReader = () => {
    setReading(null);
    gate.current.begin("detail");
    setDetailBusy(false);
  };
  function openTab(destination: Tab) {
    if (reading) closeReader();
    setSheet(null);
    setAbout(false);
    setTab(destination);
    if (tab === destination) window.scrollTo(0, 0);
  }
  const reader = () => (
    <article className={"reader card " + (reading ? "has-message" : "")}>
      {reading ? (
        <>
          <button className="text-button" onClick={closeReader}>
            <ArrowLeft size={18} />
            {t("back")}
          </button>
          <span className="eyebrow">{t("reader")}</span>
          <h2>{reading.title}</h2>
          <p className="sender">{reading.sender}</p>
          <p className="muted">{date(reading.date, true)}</p>
          {detailBusy && <p role="status">{t("loading")}</p>}
          {status(detailError)}
          <div className="message-body">{reading.content}</div>
          <div className="attachment-box">
            <h3>
              <Paperclip size={18} />
              {t("attachments")}
            </h3>
            {reading.attachments.length ? (
              reading.attachments.map((a, i) => <p key={i}>{a}</p>)
            ) : (
              <p>
                {t(reading.has_files ? "attachmentUnknown" : "noAttachments")}
              </p>
            )}
            {(reading.has_files || reading.attachments.length > 0) && (
              <>
                <p className="muted">{t("attachmentHint")}</p>
                <button className="text-button" onClick={() => void official()}>
                  {t("official")}
                  <ArrowUpRight size={16} />
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <div className="empty">
          <Mail size={36} />
          <p>{t("chooseMessage")}</p>
        </div>
      )}
    </article>
  );
  function lessonCard(
    lesson: Lesson,
    status: "canceled" | "substitution" | "",
    side?: "previousLesson" | "newLesson",
    showDate = false,
  ) {
    const subject = lesson.subject || t("unknown");
    const events = side === "previousLesson" ? [] : eventsForLesson(calendarLessonEvents, lesson);
    const showStatus =
      status && (status === "canceled" || side !== "previousLesson");
    return (
      <button
        className={`lesson-card ${status}`}
        onClick={() => setSheet(events.length === 1
          ? { event: events[0], eventLesson: lesson }
          : events.length > 1
            ? { events, eventLesson: lesson }
            : { lesson })}
      >
        {side && <span className="sr-only">{t(side)}</span>}
        <div className="lesson-time">
          <strong>{lesson.from}</strong>
          <span>{lesson.to}</span>
          {side && (
            <span
              className="lesson-number"
              aria-label={t("lesson") + " " + lesson.number}
            >
              #{lesson.number}
            </span>
          )}
          {showDate && (
            <span className="lesson-origin-date">{date(lesson.date)}</span>
          )}
        </div>
        <div className="lesson-info">
          {!side && (
            <span className="lesson-number">
              {t("lesson")} {lesson.number}
            </span>
          )}
          <h3>{subject}</h3>
          {(lesson.teacher || (!side && lesson.room)) && (
            <p className="lesson-meta">
              {lesson.teacher && <span>{lesson.teacher}</span>}
              {!side && lesson.room && (
                <span aria-label={t("room")}>{lesson.room}</span>
              )}
            </p>
          )}
          {!side && showStatus && <b>{t(status)}</b>}
        </div>
        {side && (
          <div className="lesson-change-footer">
            {showStatus && <b>{t(status)}</b>}
            {lesson.room && <span aria-label={t("room")}>{lesson.room}</span>}
          </div>
        )}
        {events.length > 0 ? (
          <span className="lesson-event-indicator" title={t("calendarLessonEvents")}>
            <CircleAlert size={18} aria-hidden="true" />
            <span className="sr-only">{t("calendarLessonEvents")}</span>
          </span>
        ) : !side && <ChevronRight size={18} />}
      </button>
    );
  }
  function finishTimetableSwipe(event: React.TouchEvent) {
    const start = timetableTouch.current;
    timetableTouch.current = null;
    if (!start || event.touches.length) return;
    const end = Array.from(event.changedTouches).find(
      (touch) => touch.identifier === start.id,
    );
    if (!end) return;
    const horizontal = end.clientX - start.x;
    const vertical = end.clientY - start.y;
    if (
      Math.abs(horizontal) < 48 ||
      Math.abs(horizontal) < Math.abs(vertical) * 1.5
    )
      return;
    const next = day + (horizontal < 0 ? 1 : -1);
    if (next < 0 || next > 6) {
      setWeek((previous) => addDays(previous, next < 0 ? -7 : 7));
    }
    setDay((next + 7) % 7);
    setViewWeek(false);
  }
  function calendar() {
    if (!account && !demo) return empty();
    return (
      <div className="calendar-pane">
        {schoolCalendar.error && <p className="calendar-warning" role="status">{t("calendarUnavailable")}</p>}
        <SchoolCalendar
          anchor={calendarAnchor}
          today={clock.date}
          view={calendarView}
          lang={lang}
          events={schoolCalendar.events}
          loading={schoolCalendar.busy}
          labels={{
            week: t("week"), month: t("calendarMonth"), previous: t("calendarPrevious"),
            next: t("calendarNext"), today: t("calendarToday"), empty: t("calendarEmpty"),
            emptyDay: t("calendarEmptyDay"), events: t("calendarEvents"), lesson: t("lesson"), loading: t("loading"),
          }}
          onAnchorChange={setCalendarAnchor}
          onViewChange={setCalendarView}
          onOpenEvent={(event) => setSheet({ event })}
        />
      </div>
    );
  }
  function timetable() {
    const lessons = payload?.Timetable;
    if (!lessons && !account && !demo) return empty();
    const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
    return (
      <div
        className="timetable"
        onTouchStart={(event) => {
          const touch = event.touches[0];
          timetableTouch.current =
            event.touches.length === 1
              ? { id: touch.identifier, x: touch.clientX, y: touch.clientY }
              : null;
        }}
        onTouchEnd={finishTimetableSwipe}
        onTouchCancel={() => (timetableTouch.current = null)}
      >
        <div className="week-toolbar glass">
          <button
            aria-label={t("previousWeek")}
            onClick={() => setWeek(addDays(week, -7))}
          >
            <ChevronLeft />
          </button>
          <div>
            <strong>
              {date(week)} – {date(addDays(week, 6))}
            </strong>
            <button
              className="text-button"
              onClick={() => {
                const now = new Date();
                setWeek(monday(now));
                setDay(timetableClock(now).dayIndex);
              }}
            >
              {t("today")}
            </button>
          </div>
          <button
            aria-label={t("nextWeek")}
            onClick={() => setWeek(addDays(week, 7))}
          >
            <ChevronRight />
          </button>
          <button
            className="week-toggle"
            aria-pressed={viewWeek}
            onClick={() => setViewWeek(!viewWeek)}
          >
            {t(viewWeek ? "day" : "week")}
          </button>
        </div>
        <div className="day-picker">
          {days.map((d, i) => (
            <button
              key={d}
              aria-pressed={day === i}
              className={day === i ? "active" : ""}
              onClick={() => setDay(i)}
            >
              <span>
                {new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en", {
                  weekday: "short",
                }).format(new Date(d + "T12:00:00"))}
              </span>
              <strong>{Number(d.slice(-2))}</strong>
              <i className={lessons?.some((l) => l.date === d) ? "dot" : ""} />
            </button>
          ))}
        </div>
        {lessons ? (
          <div className={viewWeek ? "days week-view" : "days"}>
            {days.map((d, i) => {
              const rows = lessonCards(lessons.filter((l) => l.date === d));
              const marker =
                d === clock.date ? timetableMarker(rows, clock.minutes) : null;
              return (
                <section
                  key={d}
                  className={"day-column " + (day !== i ? "inactive-day" : "")}
                >
                  <h2>
                    {new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en", {
                      weekday: "long",
                    }).format(new Date(d + "T12:00:00"))}
                    <span>{date(d)}</span>
                  </h2>
                  {!rows.length ? (
                    <div className="day-off">
                      <CalendarDays size={24} />
                      <strong>{t("dayOff")}</strong>
                      <p>{t("noLessons")}</p>
                    </div>
                  ) : (
                    <div className="day-lessons">
                      {rows.map(({ lesson, previous, change }, index) => (
                        <div className="lesson-row" key={index}>
                          {previous ? (
                            <div className="lesson-change">
                              {lessonCard(
                                previous,
                                change === "substitution"
                                  ? "substitution"
                                  : "canceled",
                                "previousLesson",
                                previous.date !== lesson.date,
                              )}
                              <ArrowRight size={16} aria-hidden="true" />
                              {lessonCard(
                                lesson,
                                change === "substitution" ? "substitution" : "",
                                "newLesson",
                              )}
                            </div>
                          ) : (
                            lessonCard(
                              lesson,
                              lesson.canceled
                                ? "canceled"
                                : lesson.substitution
                                  ? "substitution"
                                  : "",
                            )
                          )}
                          {marker?.index === index && (
                            <div
                              className="timetable-now"
                              style={{ top: marker.top }}
                            >
                              <time dateTime={clock.time}>
                                <span className="sr-only">{t("currentTime")} </span>
                                {clock.time}
                              </time>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          empty()
        )}
      </div>
    );
  }
  function grades() {
    const grades = payload?.Grades;
    if (!grades) return empty();
    const semesterRows = grades.items.filter(
      (g) => !semester || g.semester === String(semester),
    );
    const keys = gradeKeys(grades.items);
    const newKeys = new Set(archive.activity?.newGradeIds ?? []);
    const isNew = (g: Grade) => newKeys.has(keys[grades.items.indexOf(g)]);
    const weeklyRows = gradesThisWeek(semesterRows);
    const rows =
      gradeView === "newThisWeek"
        ? weeklyRows
        : semesterRows.filter((g) => gradeView === "all" || isNew(g));
    const newCount = semesterRows.filter(isNew).length;
    const stacks = gradeStacks(semesterRows, rows);
    const subjects = [...new Set(rows.map((g) => g.subject))].sort();
    return (
      <>
        <div className="grade-filters" role="group" aria-label={t("gradeDisplay")}>
          <div className="filter-chips">
            <button
              aria-pressed={gradeView === "all"}
              className={gradeView === "all" ? "active" : ""}
              onClick={() => setGradeView("all")}
            >
              {t("allGrades")}
            </button>
            <button
              aria-pressed={gradeView === "newSinceLogin"}
              className={gradeView === "newSinceLogin" ? "active" : ""}
              onClick={() => setGradeView("newSinceLogin")}
            >
              <span>
                {t("newSinceLogin")}<span aria-hidden="true">&nbsp;({newCount})</span>
              </span>
            </button>
            <button
              aria-pressed={gradeView === "newThisWeek"}
              className={gradeView === "newThisWeek" ? "active" : ""}
              onClick={() => setGradeView("newThisWeek")}
            >
              <span>
                {t("newThisWeek")}<span aria-hidden="true">&nbsp;({weeklyRows.length})</span>
              </span>
            </button>
          </div>
          <Choice
            label={t("semester")}
            value={semester}
            onChange={(v) => setSemester(Number(v))}
            close={t("close")}
            options={[
              { value: 0, label: t("allSemesters") },
              { value: 1, label: t("semester") + " 1" },
              { value: 2, label: t("semester") + " 2" },
            ]}
          />
        </div>
        <div className="summary-card">
          <div>
            <span className="eyebrow">{t("overall")}</span>
            <h2>{pair(grades.summaries[semester]?.overall)}</h2>
            <p>{t("averageHint")}</p>
          </div>
          <div className="summary-icon">
            <GraduationCap size={28} />
          </div>
          <div className="summary-footer">
            <span>
              {new Set(semesterRows.map((g) => g.subject)).size}{" "}
              {t("subjects").toLowerCase()}
            </span>
            <span>
              {semesterRows.length} {t("Grades").toLowerCase()}
            </span>
          </div>
        </div>
        <article className="card behaviour">
          <div className="section-toolbar">
            <h2>{t("behaviour")}</h2>
            <ShieldCheck size={21} />
          </div>
          {grades.behaviour
            .filter((b) => !semester || b.semester === String(semester))
            .map((b, i) => (
              <div className="behaviour-row" key={i}>
                <strong>{b.value}</strong>
                <span>{b.description}</span>
                <small>{date(b.date)}</small>
              </div>
            ))}
        </article>
        <div className="section-toolbar">
          <h2>{t("subjects")}</h2>
        </div>
        <div className="subjects">
          {subjects.map((subject, index) => (
            <article className="subject card" key={subject}>
              <div className="subject-heading">
                <span className="subject-icon">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3>{subject}</h3>
                <span className="average" title={t("averageHint")}>
                  {pair(grades.summaries[semester]?.subjects[subject])}
                </span>
              </div>
              <div className="grade-row">
                {stacks
                  .filter(({ grade }) => grade.subject === subject)
                  .map(({ grade, history }, i) => {
                    const previous = history.at(-2);
                    const fresh = history.some(isNew);
                    const label = previous
                      ? t("correction") + " " + history.map((g) => g.value).join(" → ")
                      : grade.value;
                    return (
                      <button
                        key={grade.id || i}
                        className={previous ? "grade-stack" : "grade-single"}
                        aria-label={`${subject} ${label}${fresh ? " · " + t("newGrade") : ""} · ${t("details")}`}
                        aria-haspopup="dialog"
                        onClick={() => setSheet({ grade, history })}
                      >
                        {previous && (
                          <span className={"grade grade-back " + band(previous.value)} aria-hidden="true">
                            {previous.value}
                          </span>
                        )}
                        <span className={"grade " + band(grade.value) + (fresh ? " is-new" : "")}>
                          {grade.value}
                          {fresh && <span className="grade-new-dot" aria-hidden="true" />}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </article>
          ))}
        </div>
        {!subjects.length &&
          (gradeView !== "all" ? (
            <div className="empty">
              <CheckCheck size={28} />
              <h3>
                {t(
                  gradeView === "newThisWeek"
                    ? "noWeeklyGrades"
                    : "noNewGrades",
                )}
              </h3>
            </div>
          ) : (
            empty()
          ))}
      </>
    );
  }
  async function openAttendance(entry: Attendance) {
    setSheet({ attendance: entry });
    const day = entry.date.slice(0, 10);
    const parsed = new Date(day + "T12:00:00");
    if (!Number.isFinite(+parsed)) return;
    const lessonWeek = addDays(day, -((parsed.getDay() + 6) % 7));
    const key = keyFor("Timetable", lessonWeek, 1);
    const valid = gate.current.begin("attendanceDetail");
    let lessons = archive.snapshots[key]?.payload.Timetable;
    try {
      if (demo) {
        lessons = (await demoData(lessonWeek)).Timetable.Timetable;
      } else if (!lessons && account?.session) {
        const result = await bridge.load({
          owner: account.owner,
          section: "Timetable",
          week: lessonWeek,
          page: 1,
        });
        if (!valid()) return;
        lessons = result.payload.Timetable;
        setArchive((previous) =>
          mergeArchive(previous, {
            snapshots: { [key]: result },
            details: {},
          }),
        );
      }
    } catch {
      // The attendance entry remains available when its timetable cannot load.
      return;
    }
    const candidates =
      lessons?.filter(
        (lesson) =>
          lesson.date === day && Number(lesson.number) === Number(entry.lesson),
      ) ?? [];
    const matching = candidates.filter(
      (lesson) => lesson.subject === entry.subject,
    );
    const active = matching.filter((lesson) => !lesson.canceled);
    const lesson =
      active.length === 1
        ? active[0]
        : matching.length === 1
          ? matching[0]
          : undefined;
    if (valid() && lesson) {
      setSheet((current) =>
        current?.attendance === entry ? { attendance: entry, lesson } : current,
      );
    }
  }
  function attendance() {
    const items = payload?.Attendance;
    if (!items) return empty();
    const labels: Label[] = [
      "present",
      "absent",
      "excused",
      "released",
      "late",
      "other",
    ];
    const codes =
      lang === "pl"
        ? ["O", "N", "NU", "Z", "S", "?"]
        : ["P", "A", "EA", "R", "L", "?"];
    const days = attendanceDays(items, filters);
    const summary = attendanceSummary(items, attendanceOrder);
    const formatter = new Intl.NumberFormat(lang, {
      style: "percent",
      maximumFractionDigits: 1,
    });
    const percentage = (value: number | null) =>
      value === null ? "—" : formatter.format(value / 100);
    return (
      <>
        <section className="card attendance-summary" aria-labelledby="attendance-summary-heading">
          <div className="attendance-summary-total">
            <h2 id="attendance-summary-heading">{t("attendanceOverall")}</h2>
            <strong>{percentage(summary.overall.percent)}</strong>
          </div>
          <p>{summary.overall.present}/{summary.overall.total} · {t("attendanceRecorded")}</p>
          <div className="attendance-summary-subject-header">
            <button
              type="button"
              className="attendance-summary-toggle"
              aria-expanded={attendanceSubjectsOpen}
              aria-controls="attendance-subject-results"
              onClick={() => setAttendanceSubjectsOpen((open) => !open)}
            >
              <span aria-hidden="true">{attendanceSubjectsOpen ? "▾" : "▸"}</span>
              {t("attendanceBySubject")}
            </button>
            {attendanceSubjectsOpen && summary.subjects.length > 0 && (
              <Choice
                label={t("attendanceOrder")}
                value={attendanceOrder}
                onChange={(value) => setAttendanceOrder(value === "highest" ? "highest" : "default")}
                close={t("close")}
                options={[
                  { value: "default", label: t("attendanceOrderDefault") },
                  { value: "highest", label: t("attendanceOrderHighest") },
                ]}
              />
            )}
          </div>
          <div id="attendance-subject-results" hidden={!attendanceSubjectsOpen}>
            {summary.subjects.length > 0 ? (
              <ul>
                {summary.subjects.map((row) => (
                  <li key={row.subject}>
                    <span>{row.subject}</span>
                    <strong>{percentage(row.percent)}</strong>
                  </li>
                ))}
              </ul>
            ) : <p>{t("attendanceNoSubjects")}</p>}
          </div>
        </section>
        <dialog
          ref={attendanceFilter}
          className="choice attendance-filter"
          aria-label={t("filters")}
          onClick={(event) => {
            if (event.target === attendanceFilter.current)
              attendanceFilter.current.close();
          }}
        >
          <div className="section-toolbar">
            <h2>{t("filters")}</h2>
            <button
              aria-label={t("close")}
              onClick={() => attendanceFilter.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          <div className="attendance-filter-options">
            {labels.map((label, i) => (
              <button
                key={label}
                className={"attendance-option type-" + i}
                aria-pressed={filters.includes(i)}
                onClick={() =>
                  setFilters((prev) =>
                    prev.includes(i)
                      ? prev.filter((x) => x !== i)
                      : [...prev, i],
                  )
                }
              >
                <span>{t(label)}</span>
                <b>{codes[i]}</b>
              </button>
            ))}
          </div>
          <div className="filter-actions">
            <button className="secondary" onClick={() => setFilters([])}>
              {t("clearAll")}
            </button>
            <button
              className="secondary"
              onClick={() => setFilters(labels.map((_, i) => i))}
            >
              {t("selectAll")}
            </button>
          </div>
        </dialog>
        {days.map(([dateKey, rows]) => (
          <section className="attendance-day" key={dateKey}>
            <div className="section-toolbar">
              <h2>{date(dateKey, true, true)}</h2>
            </div>
            <div
              className="card attendance-strip"
              role="group"
              aria-label={date(dateKey, true, true)}
            >
              {[...rows]
                .sort((a, b) => Number(a.lesson) - Number(b.lesson))
                .map((entry, i) => {
                  const type = attendanceType(entry);
                  return (
                    <button
                      className="attendance-row"
                      key={i}
                      aria-label={
                        t("lesson") +
                        " " +
                        entry.lesson +
                        ", " +
                        t(labels[type])
                      }
                      onClick={() => void openAttendance(entry)}
                    >
                      <strong>{entry.lesson || "—"}</strong>
                      <span className={"attendance-code type-" + type}>
                        {codes[type]}
                      </span>
                    </button>
                  );
                })}
            </div>
          </section>
        ))}
        {!days.length && empty()}
      </>
    );
  }
  function messages() {
    const list = payload?.Messages;
    const notices = payload?.Notices;
    const query = search.toLocaleLowerCase();
    return (
      <div className={inbox && reading ? "reading-message" : undefined}>
        <div className="segmented glass" role="group" aria-label={t("Messages")}>
          <button
            className={inbox ? "active" : ""}
            aria-pressed={inbox}
            onClick={() => {
              if (reading) closeReader();
              setInbox(true);
            }}
          >
            {t("Inbox")}
          </button>
          <button
            className={!inbox ? "active" : ""}
            aria-pressed={!inbox}
            onClick={() => setInbox(false)}
          >
            {t("Notices")}
          </button>
        </div>
        <label className="search-box">
          <Search size={19} />
          <span className="sr-only">
            {t(inbox ? "searchInbox" : "searchNotices")}
          </span>
          <input
            type="search"
            placeholder={t(inbox ? "searchInbox" : "searchNotices")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button aria-label={t("clearAll")} onClick={() => setSearch("")}>
              <X size={18} />
            </button>
          )}
        </label>
        {inbox ? (
          <>
            <p className="muted read-hint">{t("readHint")}</p>
            <div className={"mail-layout " + (reading ? "reading" : "")}>
              <div className="mail-list">
                {list?.items
                  .filter((m) =>
                    `${m.title} ${m.sender} ${m.content}`
                      .toLocaleLowerCase()
                      .includes(query),
                  )
                  .map((m) => (
                    <button
                      key={m.id}
                      className={
                        "mail-card card " +
                        (m.unread ? "unread " : "") +
                        (reading?.id === m.id ? "selected" : "")
                      }
                      aria-label={`${m.title} · ${t(m.unread ? "unread" : "read")}`}
                      onClick={() => void openMessage(m)}
                    >
                      <div className="mail-top">
                        <span>{m.sender}</span>
                        <time>{date(m.date)}</time>
                      </div>
                      <h3>
                        {m.unread && <i className="dot" />}
                        {m.title}
                      </h3>
                      <p>{m.content || t(m.unread ? "unread" : "read")}</p>
                      <div className="mail-meta">
                        {m.has_files && <Paperclip size={16} />}
                        <span>
                          {t(
                            reading?.id === m.id
                              ? "selected"
                              : m.unread
                                ? "unread"
                                : "read",
                          )}
                        </span>
                        <ChevronRight size={16} />
                      </div>
                    </button>
                  ))}
                {(!list ||
                  !list.items.filter((m) =>
                    `${m.title} ${m.sender} ${m.content}`
                      .toLocaleLowerCase()
                      .includes(query),
                  ).length) &&
                  empty()}
                <div className="pagination glass">
                  <button
                    disabled={page === 1}
                    aria-label={t("previousPage")}
                    onClick={() => setPage(page - 1)}
                  >
                    <ChevronLeft />
                  </button>
                  <span>
                    {t("page")} {page} /{" "}
                    {Math.max(1, Math.ceil((list?.total ?? 0) / 20))}
                  </span>
                  <button
                    disabled={!list || page * 20 >= list.total || demo}
                    aria-label={t("nextPage")}
                    onClick={() => setPage(page + 1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>
              {reader()}
            </div>
          </>
        ) : (
          <div className="notices">
            {notices
              ?.filter((n) =>
                `${n.title} ${n.author} ${n.content}`
                  .toLocaleLowerCase()
                  .includes(query),
              )
              .map((n) => (
                <details className="notice card" key={n.id}>
                  <summary>
                    <span className="eyebrow">
                      {n.author} · {date(n.date)}
                    </span>
                    <h3>{n.title}</h3>
                    <span className="text-link">
                      {t("details")} <ChevronRight size={15} />
                    </span>
                  </summary>
                  <div className="message-body">{n.content}</div>
                  {n.until && (
                    <p className="muted">
                      {t("until")}: {date(n.until, true)}
                    </p>
                  )}
                </details>
              ))}
            {(!notices ||
              !notices.filter((n) =>
                `${n.title} ${n.author} ${n.content}`
                  .toLocaleLowerCase()
                  .includes(query),
              ).length) &&
              empty()}
          </div>
        )}
      </div>
    );
  }
  async function switchAccount(owner: string) {
    gate.current.reset();
    const valid = gate.current.begin("auth");
    setBusy(true);
    setError(null);
    setAccount(null);
    setArchive(emptyArchive());
    setReading(null);
    setSheet(null);
    try {
      const result = await bridge.switchAccount({ owner });
      if (valid()) {
        setAccount(result.account);
        setArchive(result.archive);
        setSavedAccounts(result.accounts ?? []);
        setTab("Grades");
      }
    } catch (e) {
      if (valid()) setError(errorCode(e));
    } finally {
      if (valid()) setBusy(false);
    }
  }
  function profile() {
    if (about)
      return (
        <section className="card about">
          <button onClick={() => setAbout(false)}>{t("back")}</button>
          <h2>Klaso Mobile</h2>
          <p>
            {t("version")} {updates.state.currentVersion}
          </p>
          <section className="privacy">
            <ShieldCheck size={24} />
            <div>
              <h3>{t("privacy")}</h3>
              <p>{t("noTelemetry")}</p>
              <p>{t("privacyHint")}</p>
            </div>
          </section>
          <p>React · Capacitor · Rust</p>
          <button className="wide primary" onClick={() => void openGithub()}>
            {t("github")}
          </button>
        </section>
      );

    return (
      <>
        <div className="profile-banner">
          <div className="avatar">
            <UserRound size={30} />
          </div>
          <h2>{demo ? t("offlineDemo") : (account?.owner ?? t("account"))}</h2>
          <p>
            {demo
              ? t("demoHint")
              : t(
                  account?.session
                    ? account.authenticated
                      ? "connected"
                      : "savedSession"
                    : account
                      ? "cachedAccount"
                      : "signedOut",
                )}
          </p>
        </div>
        {!demo && (
          <section className="card accounts">
            <h2>{t("accounts")}</h2>
            {savedAccounts.map((owner) => (
              <div className="account-row" key={owner}>
                <button
                  disabled={busy || owner === account?.owner}
                  onClick={() => void switchAccount(owner)}
                >
                  {owner}
                  {owner === account?.owner ? " ✓" : ""}
                </button>
                <button
                  aria-label={t("forgetAccount") + " " + owner}
                  disabled={busy}
                  onClick={async () => {
                    try {
                      await bridge.forgetAccount({ owner });
                      if (account?.owner === owner)
                        setAccount(
                          (prev) => prev && { ...prev, remembered: false },
                        );
                      setSavedAccounts((prev) =>
                        prev.filter((x) => x !== owner),
                      );
                    } catch (e) {
                      setError(errorCode(e));
                    }
                  }}
                >
                  {t("forgetAccount")}
                </button>
              </div>
            ))}
            <button
              className="wide secondary"
              onClick={() => setAddAccount(!addAccount)}
            >
              {t("addAccount")}
            </button>
          </section>
        )}
        {!demo && (!account?.session || addAccount) && (
          <form className="card login-form" onSubmit={login}>
            <h2>{t("signIn")}</h2>
            <p className="muted">{t("loginHint")}</p>
            <label>
              {t("login")}
              <input
                name="login"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                defaultValue={account?.owner}
              />
            </label>
            <label>
              {t("password")}
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <label className="checkbox">
              <input name="remember" type="checkbox" />
              {t("remember")}
            </label>
            <button className="primary" disabled={busy} type="submit">
              {busy ? t("loading") : t("signIn")}
              <ArrowUpRight size={18} />
            </button>
            <p className="secure-hint">
              <ShieldCheck size={17} />
              {t("secureHint")}
            </p>
          </form>
        )}
        <section className="card settings">
          <h2>{t("appearance")}</h2>
          <label className="setting-row">
            <span>{t("language")}</span>
            <Choice
              label={t("language")}
              value={lang}
              onChange={setLang}
              close={t("close")}
              options={[
                { value: "en", label: "English" },
                { value: "pl", label: "Polski" },
              ]}
            />
          </label>
          <div className="setting-row">
            <span>{t("theme")}</span>
            <Choice
              label={t("theme")}
              value={mode}
              onChange={setMode}
              close={t("close")}
              options={[
                { value: "system", label: t("system") },
                { value: "light", label: t("light") },
                { value: "dark", label: t("dark") },
              ]}
            />
          </div>
          <p>{t("accent")}</p>
          <div className="accents">
            {accents.map((a) => (
              <button
                key={a}
                aria-pressed={accent === a}
                onClick={() => setAccent(a)}
              >
                <span className={"swatch " + a}>
                  {accent === a && <Check size={18} />}
                </span>
                {t(a)}
              </button>
            ))}
          </div>
        </section>
        <SchoolSettings school={school} t={t} demo={demo} account={account} />
        <UpdateSettings updates={updates} t={t} />
        <button className="wide secondary" onClick={() => void official()}>
          {t("official")}
          <ArrowUpRight size={18} />
        </button>
        <button className="wide secondary" onClick={() => setAbout(true)}>
          {t("about")}
        </button>
        {demo ? (
          <button className="wide secondary" onClick={exitDemo}>
            <LogOut size={18} />
            {t("exitDemo")}
          </button>
        ) : (
          <>
            <button
              className="wide secondary"
              disabled={busy}
              onClick={() => void startDemo()}
            >
              <Sparkles size={18} />
              {t("demo")}
            </button>
            {account && (
              <button className="wide danger" onClick={() => void logout()}>
                <LogOut size={18} />
                {t("signOut")}
              </button>
            )}
          </>
        )}
      </>
    );
  }
  const TabIcon = tab === "Timetable" && calendarMode ? CalendarRange : icons[tab];
  return (
    <div className="app">
      <header className="topbar glass" data-tab={tab}>
        <span className="tab-icon" aria-hidden="true">
          <TabIcon size={21} />
        </span>
        <div className="page-heading">
          <div className="topbar-title">
            <h1 id="page-title" className={tab === "Timetable" ? "sr-only" : undefined}>
              {t(tab === "Timetable" && calendarMode ? "schoolCalendar" : tab)}
            </h1>
            {tab === "Timetable" && (
              <div className="schedule-switch" role="group" aria-labelledby="page-title">
                {(["Timetable", "schoolCalendar"] as const).map((view) => {
                  const isCalendar = view === "schoolCalendar";
                  return (
                    <button
                      type="button"
                      key={view}
                      aria-label={t(isCalendar ? "calendarSwitchOn" : "calendarSwitchOff")}
                      aria-pressed={calendarMode === isCalendar}
                      onClick={() => {
                        setSheet(null);
                        setError(null);
                        setCalendarMode(isCalendar);
                      }}
                    >
                      {t(view)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {tab !== "Profile" && (account || demo) && (
            <div className="topbar-actions">
              {tab === "Attendance" && payload?.Attendance && (
                <button type="button" className="attendance-filter-trigger" aria-label={t("filters")}
                  title={t("filters")} aria-haspopup="dialog" onClick={() => attendanceFilter.current?.showModal()}>
                  <SlidersHorizontal size={18} aria-hidden="true" />
                </button>
              )}
              <RefreshButton
                updated={tab === "Timetable" && calendarMode ? schoolCalendar.updated : snapshot?.updated}
                busy={tab === "Timetable" && calendarMode ? schoolCalendar.busy : busy}
                lang={lang}
                t={t}
                onRefresh={() => {
                  if (tab === "Timetable") setCalendarRefresh((value) => value + 1);
                  if (tab !== "Timetable" || !calendarMode) void refresh();
                }}
              />
              {tab === "Timetable" && !calendarMode && (
                <button type="button" className="calendar-filter-trigger" aria-label={t("calendarFilter")}
                  title={t("calendarFilter")} aria-haspopup="dialog" onClick={() => calendarFilter.current?.showModal()}>
                  <Settings size={18} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
        <button
          className="profile-button"
          aria-label={t("Profile")}
          onClick={() => openTab("Profile")}
        >
          <UserRound size={20} />
        </button>
      </header>
      <main key={tab} className="tab-content">
        {tab !== "Profile" && (
          <UpdateNotice
            updates={updates}
            t={t}
            onManage={() => {
              setAbout(false);
              setTab("Profile");
            }}
          />
        )}
        {demo && (
          <div className="demo-banner">
            <WifiOff size={15} />
            <span>{t("offlineDemo")}</span>
            <button onClick={exitDemo} aria-label={t("exitDemo")}>
              <X size={16} />
            </button>
          </div>
        )}
        {status(error)}
        {!demo && tab !== "Profile" && school.error && status(school.error)}
        {!demo &&
          account?.session &&
          tab !== "Profile" &&
          school.monitoring?.enabled &&
          school.monitoring.permission !== "granted" && (
            <div className="card school-permission">
              <p>{t("schoolPermissionHint")}</p>
              <button
                className="text-button"
                disabled={school.settingsBusy}
                onClick={() => void school.configure(true, true)}
              >
                {t("allowNotifications")}
              </button>
            </div>
          )}
        {!ready ? (
          <div className="empty" role="status">
            {t("loading")}
          </div>
        ) : tab === "Profile" ? (
          profile()
        ) : tab === "Grades" ? (
          grades()
        ) : tab === "Timetable" ? (
          calendarMode ? calendar() : timetable()
        ) : tab === "Attendance" ? (
          attendance()
        ) : (
          messages()
        )}
      </main>
      <nav className="bottom-nav glass" aria-label="Klaso Mobile">
        {tabs.map((item) => {
          const Icon = icons[item];
          return (
            <button
              key={item}
              aria-current={tab === item ? "page" : undefined}
              className={tab === item ? "active" : ""}
              onClick={() => openTab(item)}
            >
              <span>
                <Icon size={21} />
              </span>
              <small>{t(item)}</small>
            </button>
          );
        })}
      </nav>
      <dialog ref={calendarFilter} className="choice calendar-filter" aria-label={t("calendarFilter")}
        onClick={(event) => { if (event.target === calendarFilter.current) calendarFilter.current.close(); }}>
        <div className="section-toolbar">
          <h2>{t("calendarFilter")}</h2>
          <button type="button" aria-label={t("close")} onClick={() => calendarFilter.current?.close()}><X size={20} /></button>
        </div>
        <p>{t("calendarFilterHint")}</p>
        {schoolCalendar.error && <p className="calendar-warning" role="status">{t("calendarUnavailable")}</p>}
        <div className="calendar-filter-options">
          {calendarCategoryKeys.map((category) => (
            <button type="button" key={category} aria-pressed={calendarFilters.includes(category)}
              onClick={() => setCalendarFilters((previous) => previous.includes(category)
                ? previous.filter((item) => item !== category) : [...previous, category])}>
              <span>{t(calendarCategories[category])}</span>
              {calendarFilters.includes(category) && <Check size={17} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </dialog>
      <UpdatePrompt updates={updates} t={t} />
      <TextSelection t={t} />
      <dialog
        ref={dialog}
        className="detail-sheet"
        onCancel={() => setSheet(null)}
        onClick={(e) => {
          if (e.target === dialog.current) setSheet(null);
        }}
      >
        <div className="sheet-handle" />
        <button
          className="close-sheet"
          aria-label={t("close")}
          onClick={() => setSheet(null)}
        >
          <X />
        </button>
        {sheet?.grade && (
          <>
            <span className="eyebrow">
              {t(sheet.history && sheet.history.length > 1 ? "correction" : "gradeDetails")}
            </span>
            <div className="sheet-title">
              {sheet.history?.length === 1 && (
                <span className={"grade " + band(sheet.grade.value)}>
                  {sheet.grade.value}
                </span>
              )}
              <h2>{sheet.grade.subject}</h2>
            </div>
            {sheet.history && sheet.history.length > 1 && (
              <div className="grade-comparison">
                {sheet.history.map((item, index) => (
                  <React.Fragment key={item.id || index}>
                    {index > 0 && <ArrowRight aria-hidden="true" size={24} />}
                    <span
                      className={"grade " + band(item.value)}
                      role="img"
                      aria-label={`${t(item === sheet.grade ? "correctedGrade" : "previousGrade")} ${item.value}`}
                    >
                      {item.value}
                    </span>
                  </React.Fragment>
                ))}
              </div>
            )}
            <dl>
              {(
                [
                  "category",
                  "date",
                  "teacher",
                  "weight",
                  "semester",
                  "counts",
                ] as const
              ).map((field) => (
                <div key={field}>
                  <dt>{t(field)}</dt>
                  <dd>
                    {field === "counts"
                      ? t(sheet.grade!.counts ? "yes" : "no")
                      : field === "date"
                        ? date(sheet.grade!.date, true)
                        : (sheet.grade![field] ?? t("unknown"))}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {sheet?.events && (
          <>
            <span className="eyebrow">{sheet.eventLesson?.subject}</span>
            <h2>{t("calendarLessonEvents")}</h2>
            <div className="calendar-event-choices">
              {sheet.events.map((event) => (
                <button type="button" key={event.id} onClick={() => setSheet({ event, eventLesson: sheet.eventLesson })}>
                  <span><strong>{event.title}</strong><small>{event.kind || t(calendarCategories[event.category])}</small></span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              ))}
            </div>
          </>
        )}
        {sheet?.event && (
          <>
            <span className="eyebrow">{sheet.event.kind || t(calendarCategories[sheet.event.category])}</span>
            <h2>{sheet.event.title}</h2>
            <dl>
              <div><dt>{t("date")}</dt><dd>{date(sheet.event.date, true, true)}</dd></div>
              {sheet.event.start && <div><dt>{t("time")}</dt><dd>{sheet.event.start}{sheet.event.end ? " – " + sheet.event.end : ""}</dd></div>}
              {sheet.event.subject && <div><dt>{t("subjects")}</dt><dd>{sheet.event.subject}</dd></div>}
              {sheet.event.teacher && <div><dt>{t("teacher")}</dt><dd>{sheet.event.teacher}</dd></div>}
            </dl>
            {sheet.event.description && <p className="calendar-event-description">{sheet.event.description}</p>}
          </>
        )}
        {sheet?.eventLesson && (
          <button type="button" className="text-button calendar-lesson-detail" onClick={() => setSheet({ lesson: sheet.eventLesson })}>
            {t("lessonDetails")}
          </button>
        )}
        {sheet?.attendance && (
          <>
            <span className="eyebrow">
              {t("lesson")} {sheet.attendance.lesson} · {sheet.attendance.kind}
            </span>
            <h2>{sheet.attendance.subject || t("unknown")}</h2>
            <dl>
              <div>
                <dt>{t("date")}</dt>
                <dd>{date(sheet.attendance.date, true)}</dd>
              </div>
              <div>
                <dt>{t("teacher")}</dt>
                <dd>{sheet.lesson?.teacher || "—"}</dd>
              </div>
              <div>
                <dt>{t("room")}</dt>
                <dd>{sheet.lesson?.room || "—"}</dd>
              </div>
              {sheet.lesson?.from && (
                <div>
                  <dt>{t("time")}</dt>
                  <dd>
                    {sheet.lesson.from} – {sheet.lesson.to}
                  </dd>
                </div>
              )}
            </dl>
          </>
        )}
        {sheet?.lesson && !sheet.attendance && (
          <>
            <span className="eyebrow">{t("lessonDetails")}</span>
            <h2>{sheet.lesson.subject || t("unknown")}</h2>
            <dl>
              {(["date", "teacher", "room", "time", "note"] as const).map(
                (field) => (
                  <div key={field}>
                    <dt>{t(field)}</dt>
                    <dd>
                      {field === "time"
                        ? `${sheet.lesson!.from} – ${sheet.lesson!.to}`
                        : field === "date"
                          ? date(sheet.lesson!.date, true)
                          : sheet.lesson![field] || "—"}
                    </dd>
                  </div>
                ),
              )}
            </dl>
            {(sheet.lesson.canceled || sheet.lesson.substitution) && (
              <p
                className={
                  sheet.lesson.canceled
                    ? "canceled status-pill"
                    : "substitution status-pill"
                }
              >
                {t(sheet.lesson.canceled ? "canceled" : "substitution")}
              </p>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
