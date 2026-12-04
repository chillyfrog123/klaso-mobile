import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
async function demo(page: any) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Profile", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Explore offline demo" }).click();
  await expect(page.getByText("Overall averages")).toBeVisible();
}
test("phone grades, translated preferences and accessible details", async ({
  page,
}) => {
  await demo(page);
  await expect(page.locator(".bottom-nav button")).toHaveCount(5);
  await page.locator(".grade.high").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Contributes to average")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page
    .getByRole("button", { name: "Profile", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.getByRole("radio", { name: "Polski", exact: true }).click();
  await page.getByRole("button", { name: "Fiolet", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "pl");
  await page.reload();
  await page
    .getByRole("button", { name: "Profil", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Język", exact: true }),
  ).toContainText("Polski");
  await expect(page.locator("html")).toHaveAttribute("data-accent", "Violet");
});
test("timetable, full-day attendance filtering, inbox and notices", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await demo(page);
  await page.getByRole("button", { name: "Timetable", exact: true }).click();
  await page.locator(".day-picker button").first().click();
  await expect(page.locator(".lesson-card:visible").first()).toBeVisible();
  await page.locator(".day-picker button").nth(1).click();
  const substitution = page.locator(".lesson-change:visible");
  await expect(substitution.locator("button.substitution")).toHaveCount(2);
  await expect(substitution.locator(":scope > svg")).toBeVisible();
  const previous = substitution.getByRole("button", {
    name: /Previous lesson/,
  });
  const current = substitution.getByRole("button", { name: /New lesson/ });
  await expect(previous).toContainText("Język niemiecki");
  await expect(previous).toContainText("204");
  await expect(current).toContainText("Biologia");
  await expect(current).toContainText("103");
  expect((await previous.boundingBox())?.width).toBe(
    (await current.boundingBox())?.width,
  );
  await previous.click();
  await expect(page.getByRole("dialog")).toContainText("204");
  await page.keyboard.press("Escape");
  await current.click();
  await expect(page.getByRole("dialog")).toContainText("103");
  await page.keyboard.press("Escape");
  await page.locator(".day-picker button").nth(2).click();
  const replacement = page.locator(".lesson-change:visible");
  await expect(replacement.locator(".lesson-card.canceled")).toContainText(
    "Matematyka",
  );
  await expect(
    replacement.locator(".lesson-card:not(.canceled):not(.substitution)"),
  ).toContainText("Fizyka");
  await page.locator(".day-picker button").nth(6).click();
  await expect(
    page.locator(".day-column:not(.inactive-day) .day-off strong"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  const filter = page.getByRole("dialog", { name: "Filter days" });
  await expect(filter).toBeHidden();
  await page.getByRole("button", { name: "Filter days" }).click();
  await filter.getByRole("button", { name: "Clear all", exact: true }).click();
  await filter
    .getByRole("button", { name: "Excused absence EA", exact: true })
    .click();
  await filter.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator(".attendance-row .type-0").first()).toBeVisible();
  const day = page.locator(".attendance-day").first();
  await expect(day.locator("h2")).toContainText("Monday");
  const row = day.locator(".attendance-strip");
  expect(
    await row.evaluate((strip) => {
      const tiles = [...strip.querySelectorAll<HTMLElement>(".attendance-row")];
      return (
        strip.scrollWidth > strip.clientWidth &&
        tiles.every((tile) => tile.offsetTop === tiles[0].offsetTop)
      );
    }),
  ).toBe(true);
  await day.locator(".attendance-row").first().click();
  await expect(page.getByRole("dialog")).toContainText("Teacher");
  await expect(page.getByRole("dialog")).toContainText("Room");
  await expect(page.getByRole("dialog")).toContainText("101");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  const backgrounds = [];
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveAttribute(
      "data-mode",
      colorScheme,
    );
    await page.getByRole("button", { name: "Filter days" }).click();
    backgrounds.push(
      await filter
        .locator(".attendance-option[aria-pressed=true]")
        .evaluate((option) => getComputedStyle(option).backgroundColor),
    );
    await filter.getByRole("button", { name: "Close", exact: true }).click();
  }
  expect(backgrounds[0]).not.toBe(backgrounds[1]);
  await page.getByRole("button", { name: "Messages", exact: true }).click();
  await page.locator(".mail-card").first().click();
  await expect(page.locator(".reader")).toBeVisible();
  await expect(page.locator(".mail-list")).not.toBeVisible();
  await expect(page.locator(".message-body")).toContainText("Dzień dobry");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Notices", exact: true }).click();
  await page.locator("summary").first().click();
  await expect(page.locator("details[open] .message-body")).toContainText(
    "Zapraszamy",
  );
});
test("the timetable clock moves through today's lessons and breaks", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-11-09T07:14:00Z") });
  await page.clock.pauseAt(new Date("2026-11-09T07:15:00Z"));
  await demo(page);
  await page.getByRole("button", { name: "Timetable", exact: true }).click();

  const column = page.locator(".day-column:not(.inactive-day)");
  const rows = column.locator(".lesson-row");
  const marker = column.locator(".timetable-now");
  await expect(rows.first().locator(".timetable-now time")).toHaveAttribute(
    "datetime",
    "08:15",
  );
  const firstPosition = (await marker.boundingBox())!.y;
  await page.clock.runFor(60_000);
  await expect(marker.locator("time")).toHaveText("Current time 08:16");
  expect((await marker.boundingBox())!.y).toBeGreaterThan(firstPosition);

  await page.clock.fastForward(29 * 60_000);
  await expect(rows.nth(1).locator(".timetable-now time")).toHaveAttribute(
    "datetime",
    "08:45",
  );
  expect((await marker.boundingBox())!.y).toBeLessThan(
    (await rows.nth(1).boundingBox())!.y,
  );
  await page.locator(".day-picker button").nth(1).click();
  await expect(page.locator(".timetable-now:visible")).toHaveCount(0);
  await page.locator(".day-picker button").first().click();
  await expect(marker).toBeVisible();
  await page.clock.fastForward(5 * 60 * 60_000);
  await expect(marker).toHaveCount(0);
});

test("touch swipes move one timetable day across the week boundary", async ({
  page,
}) => {
  await demo(page);
  await page.getByRole("button", { name: "Timetable", exact: true }).click();
  const days = page.locator(".day-picker button");
  await days.nth(5).click();
  const week = page.locator(".week-toolbar strong");
  const initialWeek = await week.textContent();
  const touch = await page.context().newCDPSession(page);
  await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const swipe = async (from: [number, number], to: [number, number]) => {
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: from[0], y: from[1] }],
    });
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          {
            x: from[0] + (to[0] - from[0]) * fraction,
            y: from[1] + (to[1] - from[1]) * fraction,
          },
        ],
      });
    }
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  };
  await swipe([300, 290], [90, 290]);
  await expect(days.nth(6)).toHaveAttribute("aria-pressed", "true");
  await expect(week).toHaveText(initialWeek!);
  await swipe([300, 290], [90, 290]);
  await expect(days.first()).toHaveAttribute("aria-pressed", "true");
  await expect(week).not.toHaveText(initialWeek!);
  await expect(page.locator(".lesson-card:visible").first()).toBeVisible();
  await swipe([90, 290], [300, 290]);
  await expect(days.nth(6)).toHaveAttribute("aria-pressed", "true");
  await expect(week).toHaveText(initialWeek!);
  await swipe([180, 290], [185, 185]);
  await expect(days.nth(6)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
test("320px layout, reduced motion and tablet split view", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await demo(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  expect(
    await page
      .locator(".grade.high")
      .first()
      .evaluate((el) => getComputedStyle(el, "::after").animationName),
  ).toBe("none");
  await page.screenshot({ path: "artifacts/grades-phone.png", fullPage: true });
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.getByRole("button", { name: "Messages", exact: true }).click();
  await page.locator(".mail-card").first().click();
  await expect(page.locator(".reader")).toBeVisible();
  await expect(page.locator(".mail-list")).toBeVisible();
  await page.screenshot({
    path: "artifacts/messages-tablet.png",
    fullPage: true,
  });
});

test("Android uses Material You and the iPhone preview keeps Liquid Glass", async ({
  page,
}) => {
  await demo(page);
  await expect(page.locator("html")).toHaveAttribute("data-design", "material");
  expect(
    await page
      .locator(".bottom-nav")
      .evaluate((el) => getComputedStyle(el).backdropFilter),
  ).toBe("none");
  await page.screenshot({ path: "artifacts/android-material-grades.png" });
  await page.goto("/?platform=ios");
  await page
    .getByRole("button", { name: "Profile", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Explore offline demo" }).click();
  await expect(page.getByText("Overall averages")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-design", "glass");
  expect(
    await page
      .locator(".bottom-nav")
      .evaluate((el) => getComputedStyle(el).backdropFilter),
  ).toContain("blur");
  await page.screenshot({ path: "artifacts/iphone-glass-grades.png" });
});

test("custom choices, dark theme, averages before behaviour and blue sixes", async ({
  page,
}) => {
  await demo(page);
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator(".topbar")).not.toContainText("Klaso");
  expect(
    await page
      .locator(".behaviour")
      .evaluate(
        (el) =>
          !!(
            el.compareDocumentPosition(
              document.querySelector(".summary-card")!,
            ) & Node.DOCUMENT_POSITION_PRECEDING
          ),
      ),
  ).toBe(true);
  await expect(page.locator(".grade.excellent").first()).toHaveText("6");
  await page
    .getByRole("button", { name: "Profile", exact: true })
    .first()
    .click();
  await expect(
    page.getByText("Private by design", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Klaso Mobile", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  await page.getByRole("radio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await page
    .getByRole("button", { name: "About the app", exact: true })
    .click();
  const androidBuild = readFileSync(
    new URL("../android/app/build.gradle", import.meta.url),
    "utf8",
  );
  const versionName = androidBuild.match(/versionName "([^"]+)"/)?.[1];
  expect(versionName).toBeTruthy();
  await expect(page.getByText(`Version ${versionName}`)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Klaso Mobile", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Private by design", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open GitHub", exact: true }),
  ).toHaveCount(1);
  await expect(page.locator(".about a")).toHaveCount(0);
  await expect(
    page.getByText(
      "No analytics or telemetry. Your school data stays private.",
    ),
  ).toBeVisible();
  await page.screenshot({ path: "artifacts/klaso-about-dark.png" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
});

test("attendance summary offers two orders and shows excused and released lessons", async ({
  page,
}) => {
  await demo(page);
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  const summary = page.getByRole("region", { name: "Overall attendance" });
  await expect(summary.locator(".attendance-summary-total strong")).toHaveText(/%$/);
  const filter = page.getByRole("button", { name: "Filter days" });
  await expect(page.locator("header")).toContainText("Attendance");
  await expect(page.locator("header").getByRole("button", { name: "Filter days" })).toBeVisible();
  expect(await filter.evaluate((button) => button.nextElementSibling?.getAttribute("aria-label"))).toBe("Refresh");
  const heading = summary.getByRole("button", { name: "Attendance by subject" });
  const order = summary.getByRole("button", { name: "Subject order" });
  await expect(order).toBeHidden();
  await heading.click();
  await expect(heading).toHaveAttribute("aria-expanded", "true");
  await expect(order).toHaveText(/Default order/);
  const titleBox = await heading.boundingBox();
  const orderBox = await order.boundingBox();
  expect(Math.abs(titleBox!.y + titleBox!.height / 2 - orderBox!.y - orderBox!.height / 2)).toBeLessThan(3);
  const rows = summary.locator("li");
  const defaultOrder = await rows.allTextContents();
  expect(defaultOrder.length).toBeGreaterThan(1);
  await order.click();
  const popup = summary.getByRole("dialog", { name: "Subject order" });
  await expect(popup).toBeVisible();
  await expect(popup.getByRole("radio")).toHaveCount(2);
  await expect(popup.getByRole("radio", { name: "Default order" })).toHaveAttribute("aria-checked", "true");
  await popup.getByRole("radio", { name: "Highest to lowest" }).click();
  await expect(popup).toBeHidden();
  const percentages = (await rows.locator("strong").allTextContents()).map(text =>
    text === "—" ? -1 : Number.parseFloat(text),
  );
  expect(percentages).toEqual([...percentages].sort((a, b) => b - a));
  await order.click();
  await popup.getByRole("radio", { name: "Default order" }).click();
  expect(await rows.allTextContents()).toEqual(defaultOrder);
  await expect(page.locator(".attendance-row .type-2").first()).toBeVisible();
  await expect(page.locator(".attendance-row .type-3").first()).toBeVisible();
});

test("attendance strip keeps explicit school codes before the details are opened", async ({ page }) => {
  const fixture = JSON.parse(readFileSync("src/demo.json", "utf8"));
  fixture.Attendance.Attendance = [
    { date: "2026-11-09", lesson: "1", subject: "Matematyka", kind: "Nieobecno\u015b\u0107 uspr.", present: false },
    { date: "2026-11-09", lesson: "2", subject: "Matematyka", kind: "Nieobecno\u015b\u0107 (Z)", present: false },
    { date: "2026-11-09", lesson: "3", subject: "Matematyka", kind: "Nieobecno\u015b\u0107", present: false },
  ];
  await page.route(/\/src\/demo\.json(?:\?.*)?$/, (route) =>
    route.fulfill({ contentType: "application/javascript", body: "export default " + JSON.stringify(fixture) }),
  );
  await page.addInitScript(() => localStorage.setItem("language", "pl"));
  await page.goto("/");
  await page.getByRole("button", { name: "Profil", exact: true }).first().click();
  await page.getByRole("button", { name: "Otw\u00f3rz demo offline" }).click();
  await page.getByRole("button", { name: "Frekwencja", exact: true }).click();
  await expect(page.locator(".attendance-row .attendance-code")).toHaveText(["NU", "Z", "N"]);
  await page.locator(".attendance-row").nth(1).click();
  await expect(page.getByRole("dialog")).toContainText("Nieobecno\u015b\u0107 (Z)");
});
