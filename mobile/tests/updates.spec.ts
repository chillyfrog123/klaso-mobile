import { test, expect } from "@playwright/test";

test("only a manual check opens the latest GitHub release", async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route(/https:\/\/([\w.-]+\.)?github\.com\//, async (route) => {
    requests.push(route.request().url());
    await route.fulfill({ contentType: "text/html", body: "Release notes" });
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Profile", exact: true })
    .first()
    .click();
  const updates = page.getByRole("region", { name: "App updates" });
  await expect(updates).toContainText("F-Droid");
  await expect(updates.locator("button, input, select")).toHaveCount(1);
  expect(requests).toEqual([]);
  await updates.getByRole("button", { name: "Check for updates" }).click();
  const latest =
    "https://github.com/chillyfrog123/klaso-mobile/releases/latest";
  await expect(page).toHaveURL(latest);
  expect(requests).toEqual([latest]);
});
