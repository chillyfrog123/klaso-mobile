import { expect, test } from "@playwright/test";

test("both schedule destinations fit in the phone header in either language", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [language, timetable, calendar, switchOn, switchOff] of [
    ["en", "Timetable", "School calendar", "Switch to school calendar", "Switch to timetable"],
    ["pl", "Plan lekcji", "Terminarz", "Przełącz na terminarz", "Przełącz na plan lekcji"],
  ]) {
    await page.goto("/");
    await page.evaluate((lang) => localStorage.setItem("language", lang), language);
    await page.reload();
    const nav = page.getByRole("navigation");
    await nav.getByRole("button", { name: language === "pl" ? "Profil" : "Profile" }).click();
    await page.getByRole("button", { name: language === "pl" ? "Otwórz demo offline" : "Explore offline demo" }).click();
    await nav.getByRole("button", { name: timetable }).click();
    const labelGaps = await nav.locator("small").evaluateAll((labels) => {
      const bounds = labels.map((label) => label.getBoundingClientRect());
      return bounds.slice(1).map((label, index) => label.left - bounds[index].right);
    });
    expect(Math.min(...labelGaps)).toBeGreaterThanOrEqual(4);
    const calendarButton = page.getByRole("button", { name: switchOn, exact: true });
    const timetableButton = page.getByRole("button", { name: switchOff, exact: true });
    await expect(calendarButton).toHaveText(calendar);
    await expect(timetableButton).toHaveText(timetable);
    await expect(timetableButton).toHaveAttribute("aria-pressed", "true");
    for (const button of [timetableButton, calendarButton]) {
      await expect(button).toBeInViewport({ ratio: 1 });
      expect(await button.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    }
    await calendarButton.click();
    await expect(calendarButton).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { name: calendar, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(timetableButton).toHaveAttribute("aria-pressed", "true");
  }
});

test("tab navigation opens at the top and reselecting a tab scrolls back up", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 440 });
  await page.goto("/");
  const nav = page.getByRole("navigation");
  await nav.getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Explore offline demo" }).click();
  await expect(page.getByText("Overall averages")).toBeVisible();
  const scrollDown = async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
  };
  await scrollDown();
  await nav.getByRole("button", { name: "Profile" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await scrollDown();
  await nav.getByRole("button", { name: "Profile" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
