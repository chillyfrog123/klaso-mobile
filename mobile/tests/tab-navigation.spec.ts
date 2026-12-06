import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Profile", exact: true }).first().click();
  await page.getByRole("button", { name: "Explore offline demo" }).click();
  await expect(page.getByText("Overall averages")).toBeVisible();
});

test("semester and grade view controls precede the results on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const semester = page.getByRole("button", { name: "Semester", exact: true });
  const view = page.getByRole("button", { name: "All grades", exact: true });
  const average = page.getByText("Overall averages", { exact: true });
  for (const control of [semester, view]) {
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(box.y + box.height).toBeLessThanOrEqual((await average.boundingBox())!.y);
  }
  await semester.click();
  await page.getByRole("radio", { name: "Semester 2", exact: true }).click();
  await expect(semester).toContainText("Semester 2");
});

test("inbox search follows the list in phone and split-pane message views", async ({ page }) => {
  await page.getByRole("button", { name: "Messages", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Search this inbox page" });
  await search.fill("Wycieczka");
  await page.getByRole("button", { name: /Wycieczka klasowa/ }).click();
  await expect(page.getByRole("heading", { name: /Wycieczka klasowa/ })).toBeVisible();
  await expect(search).toBeHidden();
  await expect(page.getByText("Opening a message may mark it as read on Librus.")).toBeHidden();
  await page.setViewportSize({ width: 820, height: 900 });
  await expect(search).toBeVisible();
  await expect(search).toHaveValue("Wycieczka");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(search).toBeVisible();
  await expect(search).toHaveValue("Wycieczka");
  await page.getByRole("button", { name: "Notices", exact: true }).click();
  await expect(page.getByRole("button", { name: "Notices", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Inbox", exact: true })).toHaveAttribute("aria-pressed", "false");
});
