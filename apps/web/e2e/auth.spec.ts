import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("keeps the landing public and redirects guests away from chat", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Your people/ })).toBeVisible();

  await page.goto("/chat");
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("registers, checks protected routes, rejects revoked sessions, and signs in again", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Get started" }).click();
  await expect(page).toHaveURL("/register");
  await expect(page.getByText("Use at least 12 characters.")).toBeVisible();

  const username = `browser_${randomUUID().replaceAll("-", "")}`;
  const email = `${username}@example.com`;
  const password = randomUUID();
  const name = "PChat Browser Test";

  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password", exact: true }).click();
  await page.getByLabel("Confirm password", { exact: true }).fill("different-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL("/chat");
  await expect(page.getByLabel(`Account for ${name}`).filter({ visible: true })).toBeVisible();
  const cookie = (await context.cookies()).find(({ name }) => name === "better-auth.session_token");
  if (!cookie) throw new Error("Expected an authentication cookie after registration");

  await page.reload();
  await expect(page.getByLabel(`Account for ${name}`).filter({ visible: true })).toBeVisible();
  for (const route of ["/login", "/register"]) {
    await page.goto(route);
    await expect(page).toHaveURL("/chat");
  }
  await page.getByLabel(`Account for ${name}`).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await page.goto("/chat");
  await expect(page).toHaveURL("/login");

  await context.addCookies([cookie]);
  await page.goto("/chat");
  await expect(page).toHaveURL("/login");
  await context.clearCookies();
  await context.addCookies([{ ...cookie, value: "forged-session" }]);
  await page.goto("/chat");
  await expect(page).toHaveURL("/login");
  await context.clearCookies();

  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("incorrect-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Check your email address and password");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/chat");
  await expect(page.getByLabel(`Account for ${name}`).filter({ visible: true })).toBeVisible();
  await page.getByLabel(`Account for ${name}`).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
});


test("public and authentication screens fit each viewport in both themes", async ({ page }) => {
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    for (const [width, height] of [[1440, 900], [1280, 900], [768, 1024], [390, 844], [320, 700]]) {
      await page.setViewportSize({ width, height });
      for (const [route, heading] of [["/", /Your people/], ["/login", /Welcome back/], ["/register", /Make yourself at home/]] as const) {
        await page.goto(route);
        await expect(page.getByRole("heading", { name: heading })).toBeVisible();
        await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`));
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    }
  }
});
