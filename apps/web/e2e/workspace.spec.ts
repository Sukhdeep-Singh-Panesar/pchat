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

      if (width === 390) {
        await page.getByRole("link", { name: "Back to Messages" }).click();
      } else if (width === 768) {
        await page.goBack();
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
