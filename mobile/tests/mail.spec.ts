import { test, expect } from "@playwright/test";
import fixtures from "../src/demo.json" with { type: "json" };

test.beforeEach(async ({ page }) => {
  await page.addInitScript((data) => {
    const calls: any[] = [];
    (window as any).calls = calls;
    (window as any).__bridge = {
      bootstrap: async () => ({
        account: { owner: "example", session: true },
        archive: { snapshots: {}, details: {} },
      }),
      language: async () => {},
      monitoring: async () => ({
        enabled: false,
        permission: "granted",
        background: false,
      }),
      setSchoolPaused: async () => {},
      consumeNotification: async () => ({}),
      load: async ({ section }: any) => ({
        payload: (data as any)[section] ?? { Calendar: [] },
        updated: new Date().toISOString(),
      }),
      directory: async ({ group }: any) => ({
        options: !group
          ? [
              { id: "tutors", name: "Tutors" },
              { id: "teachers", name: "Teachers" },
            ]
          : group === "teachers"
            ? [
                { id: "3", name: "Anna Test" },
                { id: "4", name: "Jan Test" },
              ]
            : [{ id: "5", name: "Piotr Test" }],
      }),
      sendMessage: async (payload: any) => {
        calls.push(payload);
        if (calls.length === 1) throw Error("timeout");
      },
      detail: async () => ({
        message: {
          ...data.Messages.Messages.items[0],
          content: "Link https://liblink.pl/Test. javascript:alert(1)",
          attachments: ["Plan.pdf"],
          attachmentIds: ["12"],
        },
      }),
      openAttachment: async (payload: any) => {
        calls.push(payload);
      },
      openLink: async (payload: any) => {
        calls.push(payload);
      },
    };
  }, fixtures);
  await page.route(/\/src\/bridge\.ts(?:\?.*)?$/, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: 'export const native=true,bridge=window.__bridge,official=async()=>{},openGithub=async()=>{},errorCode=()=>"requestFailed",demoData=async()=>({});',
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Messages", exact: true }).click();
});

test("compose for several groups, preserve unconfirmed draft and only send explicitly", async ({
  page,
}) => {
  await page.getByRole("button", { name: "New message" }).click();
  const form = page.getByRole("dialog");
  const send = form.getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeDisabled();
  await form.getByLabel("Search recipients").fill("anna");
  await expect(form.getByText("Jan Test")).toHaveCount(0);
  await form.getByLabel("Anna Test").check();
  await form.getByLabel("Recipient group").selectOption("tutors");
  await form.getByLabel("Piotr Test").check();
  await form.getByLabel("Subject").fill(" Temat ");
  await form.getByLabel("Message body").fill("Dzień dobry!\nA & B");
  await send.click();
  await expect(form.getByRole("alert")).toContainText("Delivery unconfirmed");
  await expect(form.getByLabel("Message body")).toHaveValue(
    "Dzień dobry!\nA & B",
  );
  await expect(page.evaluate(() => (window as any).calls)).resolves.toEqual([
    {
      owner: "example",
      ids: ["3", "5"],
      subject: "Temat",
      body: "Dzień dobry!\nA & B",
    },
  ]);
  await send.click();
  await expect(page.getByText("Message sent.")).toBeVisible();
  await page.getByRole("button", { name: "New message" }).click();
  await expect(form.getByLabel("Subject")).toHaveValue("");
});
test("open redirect and resolve file using current owner and message", async ({
  page,
}) => {
  await page.locator(".mail-card").first().click();
  await expect(page.locator(".message-body a")).toHaveCount(1);
  await page.getByRole("link", { name: "https://liblink.pl/Test" }).click();
  await page.getByRole("button", { name: "Plan.pdf" }).click();
  expect(await page.evaluate(() => (window as any).calls)).toEqual([
    { url: "https://liblink.pl/Test" },
    {
      owner: "example",
      id: fixtures.Messages.Messages.items[0].id,
      file: "12",
    },
  ]);
});
