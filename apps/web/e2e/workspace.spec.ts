import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

async function registerForWorkspace(page: Page) {
  const username = `workspace_${randomUUID().replaceAll("-", "")}`;
  const response = await page.request.post("http://localhost:3201/api/auth/sign-up/email", {
    headers: { Origin: "http://localhost:3200" },
    data: { name: "Jamie Davis", username, email: `${username}@example.com`, password: randomUUID() },
  });
  expect(response.status()).toBe(200);
}

test("protects direct conversation routes", async ({ page }) => {
  await page.goto("/chat/demo-maya-chen");
  await expect(page).toHaveURL("/login");
  await page.goto("/chat/no-such-conversation");
  await expect(page).toHaveURL("/login");
});

test("filters locally, keeps search across navigation, and handles unknown IDs", async ({ page }) => {
  await registerForWorkspace(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/chat");
  const search = page.getByRole("searchbox", { name: "Search conversations" });
  await search.fill("missing sample");
  await expect(page.getByRole("status")).toHaveText("No conversations found.");
  await search.fill("mAyA");
  const row = page.getByRole("link", { name: "Maya Chen", exact: true });
  await expect(page.getByRole("link", { name: "Alex Rivera", exact: true })).toHaveCount(0);
  await search.focus();
  await page.keyboard.press("Tab");
  await expect(row).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/chat/demo-maya-chen");
  await expect(row).toHaveAttribute("aria-current", "page");
  await expect(search).toHaveValue("mAyA");

  const response = await page.goto("/chat/no-such-conversation");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Conversation not found" })).toBeVisible();
  await page.getByRole("link", { name: "Back to Messages", exact: true }).click();
  await expect(page).toHaveURL("/chat");
});

test("renders responsive list and detail views in both themes", async ({ page }, testInfo) => {
  await registerForWorkspace(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/chat");
  const html = page.locator("html");
  const rail = page.getByRole("navigation", { name: "Workspace navigation", exact: true });
  const sidebar = page.getByRole("complementary", { name: "Conversations" });
  const detail = page.locator("[data-chat-detail]");
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  const screenshot = async (name: string) => {
    await page.screenshot({ path: testInfo.outputPath(`${name}.png`), animations: "disabled" });
  };

  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    if (theme === "dark") await expect(html).toHaveClass(/\bdark\b/);
    else await expect(html).toHaveClass(/\blight\b/);

    for (const [width, height] of [[1440, 900], [1280, 900], [768, 1024], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect(sidebar).toBeVisible();
      if (width >= 1024) {
        await expect(rail).toHaveCSS("width", "72px");
        await expect(sidebar).toHaveCSS("width", "336px");
        await expect(page.getByRole("heading", { name: "A little hello goes a long way." })).toBeVisible();
      } else {
        await expect(sidebar).toHaveCSS("width", `${width}px`);
        await expect(page.getByRole("heading", { name: "A little hello goes a long way." })).toBeHidden();
      }
      expect(await overflow()).toBe(false);
      await screenshot(`${width}-${theme}-list`);

      await page.getByRole("link", { name: "Maya Chen", exact: true }).click();
      await expect(page).toHaveURL("/chat/demo-maya-chen");
      await expect(detail.getByRole("heading", { name: "Maya Chen" })).toBeVisible();
      if (width === 768) await expect(sidebar).toHaveCSS("width", "280px");
      if (width === 390) await expect(sidebar).toBeHidden();
      expect(await overflow()).toBe(false);
      await screenshot(`${width}-${theme}-selected`);

      if (width <= 768) {
        await page.getByRole("link", { name: "Back to Messages" }).click();
      } else {
        await rail.getByRole("link", { name: "Messages", exact: true }).click();
      }
      await expect(page).toHaveURL("/chat");
    }
  }

  const themeToggle = page.getByRole("button", { name: /Theme: System/ });
  await themeToggle.click();
  await expect(html).toHaveClass(/\blight\b/);
});


test("shows the selected transcript and keeps drafts local to the conversation", async ({ page }) => {
  await registerForWorkspace(page);
  await page.setViewportSize({ width: 1280, height: 550 });
  await page.goto("/chat/demo-maya-chen");

  const history = page.getByRole("region", { name: "Message history" });
  const sidebar = page.getByRole("complementary", { name: "Conversations" });
  const list = sidebar.getByRole("list");
  await expect(history.getByText("Today, December 2")).toBeVisible();
  await expect(history.getByRole("listitem")).toHaveCount(7);

  const incoming = history.getByText(/^Hey Jamie!/);
  const outgoing = history.getByText(/^I did!/);
  const incomingBox = await incoming.boundingBox();
  const outgoingBox = await outgoing.boundingBox();
  expect(incomingBox!.x).toBeLessThan(outgoingBox!.x);

  const composer = page.getByRole("textbox", { name: "Message", exact: true });
  const send = page.getByRole("button", { name: "Send message" });
  await composer.fill("First line\nSecond line");
  await expect(composer).toHaveValue("First line\nSecond line");
  await expect(send).toBeDisabled();

  const before = await send.boundingBox();
  const sidebarScroll = await list.evaluate((element) => element.parentElement!.scrollTop);
  await history.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  expect(await history.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await list.evaluate((element) => element.parentElement!.scrollTop)).toBe(sidebarScroll);
  expect(await send.boundingBox()).toEqual(before);
  await list.evaluate((element) => { element.parentElement!.scrollTop = 100; });
  expect(await list.evaluate((element) => element.parentElement!.scrollTop)).toBeGreaterThan(0);

  await sidebar.getByRole("link", { name: "Alex Rivera", exact: true }).click();
  await expect(history).toHaveText("No demo messages in this conversation.");
  await expect(composer).toHaveValue("");
  await sidebar.getByRole("link", { name: "Maya Chen", exact: true }).click();
  await expect(history.getByRole("listitem")).toHaveCount(7);
  await expect(composer).toHaveValue("");
});

test("wraps multiline and unbroken message text on a narrow screen", async ({ page }) => {
  await registerForWorkspace(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chat/demo-maya-chen");
  const message = page.getByRole("region", { name: "Message history" }).getByRole("listitem").first().locator("p");
  await expect(message).toHaveText(/^Hey Jamie!/);
  const height = (await message.boundingBox())!.height;
  await message.evaluate((element) => {
    element.textContent = `First line\n${"unbroken".repeat(60)}\nLast line`;
  });
  expect((await message.boundingBox())!.height).toBeGreaterThan(height);
  expect(await message.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
