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

    for (const [width, height] of [[1440, 900], [1280, 900], [768, 1024], [390, 844], [320, 700]]) {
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
      if (width < 768) await expect(sidebar).toBeHidden();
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

test("protects all people and settings routes", async ({ page }) => {
  for (const path of ["/chat/discover", "/chat/discover/demo-user-maya-chen", "/chat/settings", "/chat/new"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
  }
});

test("searches public demo people and opens an existing conversation", async ({ page }) => {
  await registerForWorkspace(page);
  await page.goto("/chat");
  await page.getByRole("link", { name: "Discover", exact: true }).click();
  await expect(page.getByRole("link", { name: "Discover", exact: true })).toHaveAttribute("aria-current", "page");
  const search = page.getByRole("searchbox", { name: "Search by name or username" });
  await search.fill("a");
  await search.press("Enter");
  await expect(page.getByRole("search").getByRole("alert")).toContainText("2–80");
  await search.fill("  mAyA   cHeN ");
  await search.press("Enter");
  const people = page.getByRole("list", { name: "People on PChat" });
  await expect(people.getByRole("listitem")).toHaveCount(1);
  await search.fill("@MAYACHEN");
  await search.press("Enter");
  await expect(people.getByRole("listitem")).toHaveCount(1);
  await search.fill("mayaa");
  await search.press("Enter");
  await expect(page.getByRole("status")).toContainText("No one found");
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toBeFocused();
  await expect(people.getByRole("link", { name: /Maya Chen @mayachen/ })).toBeVisible();
  await people.getByRole("link", { name: /Maya Chen @mayachen/ }).click();
  await expect(page.getByRole("heading", { name: "Maya Chen" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Maya Chen" })).toBeVisible();
  await page.getByRole("link", { name: "Start conversation", exact: true }).click();
  await expect(page).toHaveURL("/chat/demo-maya-chen");

  const options = page.getByRole("button", { name: "Conversation options" });
  await options.focus();
  await options.press("Enter");
  const profile = page.getByRole("link", { name: "View public profile" });
  await expect(profile).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(options).toBeFocused();
  await expect(profile).toHaveCount(0);
  await options.press("Enter");
  await profile.click();
  await expect(page).toHaveURL("/chat/discover/demo-user-maya-chen");
  await page.goBack();
  await expect(page).toHaveURL("/chat/demo-maya-chen");
  await page.goto("/chat/discover/unknown");
  await expect(page.getByRole("heading", { name: "Profile not found" })).toBeVisible();
});

test("picks a demo participant, validates a persisted display name and switches themes", async ({ page }) => {
  await registerForWorkspace(page);
  await page.goto("/chat");
  await page.getByRole("link", { name: "New conversation", exact: true }).first().click();
  await expect(page.getByRole("dialog", { name: "New conversation" })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search by name or username" });
  await search.fill("Maya");
  await search.press("Enter");
  await page.getByRole("button", { name: /Maya Chen @mayachen/ }).click();
  await page.getByRole("link", { name: "Open conversation" }).click();
  await expect(page).toHaveURL("/chat/demo-maya-chen");

  const account = page.getByRole("button", { name: "Account for Jamie Davis" });
  await account.focus();
  await account.press("Enter");
  await expect(page.getByRole("dialog", { name: "Account for Jamie Davis" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await account.press("Enter");
  await page.getByRole("dialog", { name: "Account for Jamie Davis" }).getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL("/chat/settings");
  await expect(page.getByRole("navigation").getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");

  const name = page.getByLabel("Display name");
  const save = page.getByRole("button", { name: "Save changes" });
  for (const invalid of ["   ", "😀".repeat(81)]) {
    await name.fill(invalid);
    await save.click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("1 and 80");
  }
  await name.fill(`  ${"😀".repeat(80)}  `);
  await save.click();
  await expect(page.getByRole("status")).toContainText("Profile updated successfully");
  await expect(name).toHaveValue("😀".repeat(80));
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(name).toHaveValue("😀".repeat(80));
  await expect(page.getByRole("button", { name: "Dark", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("captures discovery and profile screens at each responsive width", async ({ page }, testInfo) => {
  await registerForWorkspace(page);
  await page.goto("/chat");
  const capture = async (name: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${name}.png`), animations: "disabled" });
  };

  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`));
    for (const [width, height] of [[1440, 900], [1280, 900], [768, 1024], [390, 844], [320, 700]]) {
      await page.setViewportSize({ width, height });
      const suffix = `${width}-${theme}`;
      await page.goto("/chat/discover");
      await expect(page.getByRole("navigation").getByRole("link", { name: "Discover" })).toHaveAttribute("aria-current", "page");
      await capture(`discover-${suffix}`);
      await page.goto("/chat/new");
      await expect(page.getByRole("dialog", { name: "New conversation" })).toBeVisible();
      const search = page.getByRole("searchbox", { name: "Search by name or username" });
      await search.fill("maya");
      await search.press("Enter");
      await page.getByRole("button", { name: /Maya Chen @mayachen/ }).click();
      await capture(`new-${suffix}`);
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL("/chat");
      await page.goto("/chat/discover/demo-user-maya-chen");
      await capture(`profile-${suffix}`);
      await page.goto("/chat/settings");
      await page.getByRole("button", { name: theme === "light" ? "Light" : "Dark", exact: true }).click();
      await capture(`settings-${suffix}`);
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByRole("status")).toContainText("Profile updated successfully");
      await page.getByRole("button", { name: "Save changes" }).blur();
      await capture(`updated-${suffix}`);
      await page.getByRole("button", { name: "System", exact: true }).click();
      await page.goto("/chat/demo-maya-chen");
      await page.getByRole("button", { name: "Conversation options" }).click();
      await capture(`menu-${suffix}`);
    }
  }
});


test("normalises discovery searches before validating Unicode length", async ({ page }) => {
  await registerForWorkspace(page);
  await page.goto("/chat/discover");
  const form = page.getByRole("search");
  const search = form.getByRole("searchbox");
  const people = page.getByRole("list", { name: "People on PChat" });
  const alert = form.getByRole("alert");

  for (const term of [" \t@ ", "@a", "   ", "@😀", "😀".repeat(81), "ma\0ya"]) {
    await search.fill(" @  MaYa   ChEn ");
    await search.press("Enter");
    await expect(people.getByRole("listitem")).toHaveCount(1);
    await expect(page.getByRole("status")).toHaveText("1 matching person");

    await search.fill(term);
    await search.press("Enter");
    await expect(alert).toContainText("2–80");
    await expect(people).toHaveCount(0);
    await expect(search).toHaveAttribute("aria-invalid", "true");
  }

  for (const term of ["@😀界", `@ ${"😀".repeat(80)}`, `Maya${" ".repeat(81)}Chen`]) {
    await search.fill(term);
    await search.press("Enter");
    await expect(alert).toHaveCount(0);
    await expect(page.getByRole("status")).toBeAttached();
  }

  await expect(people.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Clear search" }).press("Enter");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(people.getByRole("listitem")).toHaveCount(5);
});

test("invalid or cleared picker searches discard the selected participant", async ({ page }, testInfo) => {
  await registerForWorkspace(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/chat/new");
  const dialog = page.getByRole("dialog", { name: "New conversation" });
  const search = dialog.getByRole("searchbox");
  const maya = dialog.getByRole("button", { name: /Maya Chen @mayachen/ });
  const open = dialog.getByRole("link", { name: "Open conversation" });

  await expect(dialog.getByRole("button", { name: "Close new conversation" })).toBeFocused();
  for (const invalid of ["@", "@a"]) {
    await search.fill("  @MAYACHEN  ");
    await search.press("Enter");
    await maya.press("Space");
    await expect(open).toBeVisible();

    await search.fill(invalid);
    await search.press("Enter");
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(maya).toHaveCount(0);
    await expect(open).toHaveCount(0);
  }
  await page.screenshot({ path: testInfo.outputPath("invalid-picker-320.png") });
  await dialog.getByRole("button", { name: "Clear search" }).press("Enter");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(dialog.getByRole("status")).toHaveText("Search to find a demo participant.");
  await expect(open).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close new conversation" }).focus();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/chat");
});
