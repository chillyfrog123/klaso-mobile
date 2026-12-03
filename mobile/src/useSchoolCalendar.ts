import { useEffect, useState } from "react";
import { bridge, errorCode } from "./bridge";
import {
  addDays,
  monday,
  type Account,
  type Archive,
  type RequestGate,
  type Snapshot,
} from "./model";
import type { CalendarEvent } from "./schoolCalendarModel";

const demoEvents = [
  ["test", "Algebra test", "Sprawdzian z algebry", "08:10", "Matematyka", 0],
  ["quiz", "Warm-up quiz", "Kartkówka powtórkowa", "08:30", "Matematyka", 0],
  [
    "homework",
    "Reading assignment",
    "Zadanie z lektury",
    "09:10",
    "Język polski",
    0,
  ],
  ["teacher_absence", "Teacher absent", "Nieobecność nauczyciela", null, "", 2],
] as const;

export function useSchoolCalendar({
  months,
  archive,
  ingest,
  account,
  demo,
  lang,
  refresh,
  gate,
}: {
  months: string[];
  archive: Archive;
  ingest: (months: Record<string, Snapshot>) => void;
  account: Account | null;
  demo: boolean;
  lang: string;
  refresh: number;
  gate: RequestGate;
}) {
  const identity = demo ? "demo:" + lang : (account?.owner ?? "");
  const monthKey = months.join(",");
  const [progress, setProgress] = useState<{
    key: string;
    busy: boolean;
    error?: ReturnType<typeof errorCode>;
  }>({ key: "", busy: false });
  const key = identity + ":" + monthKey;
  const [loadedDemo, setLoadedDemo] = useState<{
    identity: string;
    months: Record<string, Snapshot>;
  }>({ identity: "", months: {} });
  const demoSnapshots =
    loadedDemo.identity === identity ? loadedDemo.months : {};
  const cached = demo ? demoSnapshots : archive.snapshots;
  useEffect(() => {
    if (!monthKey || (!demo && !account?.session)) return;
    let active = true;
    const requested = monthKey.split(",");
    const valid = gate.begin("schoolCalendar");
    setProgress({ key, busy: true });
    const load = async (month: string): Promise<Snapshot> => {
      if (!demo)
        return bridge.load({
          owner: account!.owner,
          section: "Calendar",
          week: month,
          page: 1,
        });
      const base = monday();
      const events: CalendarEvent[] = demoEvents.map(
        ([category, en, pl, start, subject, offset]) => ({
          category,
          id: "demo-" + category,
          title: lang === "pl" ? pl : en,
          kind: "",
          date: addDays(base, offset),
          start,
          end: null,
          lesson: null,
          subject,
          description: "",
        }),
      );
      return {
        payload: {
          Calendar: events.filter((event) =>
            event.date.startsWith(month.slice(0, 7)),
          ),
        },
        updated: new Date().toISOString(),
      };
    };
    void Promise.all(
      requested.map(async (month) => {
        const cache = "Calendar:" + month;
        try {
          const snapshot = await load(month);
          if (!active || !valid()) return undefined;
          if (demo) {
            setLoadedDemo((previous) => ({
              identity,
              months: {
                ...(previous.identity === identity ? previous.months : {}),
                [cache]: snapshot,
              },
            }));
          } else ingest({ [cache]: snapshot });
        } catch (e) {
          return errorCode(e);
        }
      }),
    ).then((errors) => {
      if (active && valid())
        setProgress({ key, busy: false, error: errors.find(Boolean) });
    });
    return () => {
      active = false;
    };
  }, [key, refresh, account?.session, demo]);
  const snapshots = months.map((month) => cached["Calendar:" + month]);
  const events = [
    ...new Map(
      snapshots.flatMap((snapshot) =>
        (snapshot?.payload.Calendar ?? []).map(
          (event) => [event.date + ":" + event.id, event] as const,
        ),
      ),
    ).values(),
  ];
  return {
    events,
    busy: progress.key === key && progress.busy,
    error: progress.key === key ? progress.error : undefined,
    updated: snapshots
      .map((s) => s?.updated ?? "")
      .filter(Boolean)
      .sort()
      .at(0),
  };
}
