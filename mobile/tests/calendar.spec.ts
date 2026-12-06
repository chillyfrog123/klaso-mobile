import { test, expect } from "@playwright/test";

test("calendar switches week and month and opens event details", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.clock.setFixedTime(new Date("2026-11-09T08:30:00+01:00"));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Profile", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Explore offline demo" }).click();
  await page.getByRole("button", { name: "Timetable", exact: true }).click();
  await page.getByRole("button", { name: "Switch to school calendar" }).click();
  await expect(
    page.getByRole("heading", { name: "School calendar" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Week", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const testEvent = page.getByRole("button", {
    name: "Algebra test",
    exact: true,
  });
  await expect(testEvent).toBeVisible();
  expect((await testEvent.boundingBox())!.width).toBeGreaterThan(220);
  await expect(testEvent).toContainText("08:10");
  await expect(testEvent).toContainText("Matematyka");
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Month", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const days = page.locator(".school-calendar-grid-month .school-calendar-day");
  await expect(days).toHaveCount(42);
  expect(
    await days.evaluateAll(
      (cells) =>
        new Set(
          cells.slice(0, 7).map((cell) => cell.getBoundingClientRect().left),
        ).size,
    ),
  ).toBe(7);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  const dateButton = (day: string) =>
    days.filter({ has: page.locator(`time[datetime="${day}"]`) });
  await dateButton("2026-11-09").focus();
  await page.keyboard.press("ArrowRight");
  await expect(dateButton("2026-11-10")).toBeFocused();
  await expect(dateButton("2026-11-10")).toHaveAttribute("aria-pressed", "true");
  await dateButton("2026-11-11").click();
  await expect(dateButton("2026-11-11")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page
    .getByRole("button", { name: "Teacher absent", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Teacher absent");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await dateButton("2026-11-10").click();
  await expect(page.getByText("No school events on this day")).toBeVisible();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(dateButton("2026-11-09")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: /Algebra test/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Algebra test");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Next period" }).click();
  await expect(page.getByRole("button", { name: /Algebra test/ })).toHaveCount(
    0,
  );
});

test("timetable event badges open one event or a list and obey category filters", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-11-09T08:30:00+01:00"));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Profile", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Explore offline demo" }).click();
  await page.getByRole("button", { name: "Timetable", exact: true }).click();
  const math = page
    .locator(".lesson-card")
    .filter({ hasText: "Matematyka" })
    .first();
  const polish = page
    .locator(".lesson-card")
    .filter({ hasText: "Język polski" })
    .first();
  await polish.click();
  await expect(page.getByRole("dialog")).toContainText("Reading assignment");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await math.click();
  await expect(page.getByRole("dialog")).toContainText("Lesson events");
  await page.getByRole("button", { name: /Algebra test/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Algebra test");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Timetable event filters" }).click();
  await page.getByRole("button", { name: "Tests", exact: true }).click();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await math.click();
  await expect(page.getByRole("dialog")).toContainText("Warm-up quiz");
  await expect(page.getByRole("dialog")).not.toContainText("Algebra test");
});

test("native calendar requests separate months and preserves cached events if refresh fails", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-01T10:00:00+01:00"));
  await page.addInitScript(() => {
    const w = window as Window & {
      __months?: string[];
      __failCalendar?: boolean;
      __calendarBridge?: unknown;
    };
    w.__months = [];
    w.__calendarBridge = {
      bootstrap: async () => ({
        account: { owner: "fictional-calendar", session: true },
        archive: { snapshots: {}, details: {} },
      }),
      language: async () => {},
      monitoring: async () => ({ enabled: false, permission: "granted" }),
      consumeNotification: async () => ({}),
      load: async ({ section, week }: { section: string; week: string }) => {
        if (section !== "Calendar")
          return {
            payload: { Timetable: [] },
            updated: "2026-12-01T09:00:00Z",
          };
        w.__months!.push(week);
        if (w.__failCalendar) throw new Error("requestFailed");
        return {
          payload: {
            Calendar:
              week === "2026-11-01"
                ? [
                    {
                      id: "native-demo",
                      title: "November project",
                      date: "2026-11-30",
                      category: "other",
                      kind: "Project",
                      start: null,
                      end: null,
                      lesson: null,
                      subject: "",
                      description: "",
                    },
                  ]
                : [],
          },
          updated: "2026-12-01T09:00:00Z",
        };
      },
    };
  });
  await page.route(/\/src\/bridge\.ts(?:\?.*)?$/, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: 'export const native=true,bridge=window.__calendarBridge,official=async()=>{},openGithub=async()=>{},errorCode=()=>"requestFailed",demoData=async()=>({});',
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to school calendar" }).click();
  await expect(
    page.getByRole("button", { name: "November project" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as Window & { __months?: string[] }).__months,
    ),
  ).toEqual(expect.arrayContaining(["2026-11-01", "2026-12-01"]));
  await page.evaluate(() => {
    (window as Window & { __failCalendar?: boolean }).__failCalendar = true;
  });
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(
    page
      .locator(".calendar-pane")
      .getByRole("status")
      .filter({ hasText: "Could not update school events" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "November project" }),
  ).toBeVisible();
});
