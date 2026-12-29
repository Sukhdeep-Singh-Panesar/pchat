import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

const api = "http://localhost:3201";
const origin = "http://localhost:3200";
const profileUrl = `${api}/users/me`;

async function register(request: APIRequestContext, name: string) {
  const username = `profile_${randomUUID().replaceAll("-", "")}`;
  const email = `${username}@example.com`;
  const password = randomUUID();
  const response = await request.post(`${api}/api/auth/sign-up/email`, {
    headers: { Origin: origin },
    data: { name, username, email, password },
  });
  expect(response.status()).toBe(200);
  return { username, email, password };
}

test("saves through a credentialed browser PATCH and keeps accounts isolated", async ({ page, playwright }) => {
  const otherRequest = await playwright.request.newContext();
  const second = await register(otherRequest, "Second User").finally(() => otherRequest.dispose());
  const first = await register(page.request, "First User");
  await page.goto("/chat/settings");
  const name = page.getByLabel("Display name", { exact: true });
  await expect(name).toHaveValue("First User");
  await expect(page.getByLabel("Username", { exact: true })).toHaveValue(first.username);
  await expect(page.getByLabel("Profile image URL")).toHaveAttribute("readonly", "");
  await expect(page.getByText(first.email)).toHaveCount(0);

  let patches = 0;
  const release = Promise.withResolvers<void>();
  await page.route(profileUrl, async (route) => {
    if (route.request().method() === "PATCH") {
      patches++;
      await release.promise;
    }
    await route.continue();
  });

  const save = page.getByRole("button", { name: "Save changes" });
  for (const invalid of ["  ", "😀".repeat(81)]) {
    await name.fill(invalid);
    await save.click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("1 and 80");
    expect(patches).toBe(0);
  }

  await name.fill("  Revised Name  ");
  const sent = page.waitForRequest((request) => request.url() === profileUrl && request.method() === "PATCH");
  const received = page.waitForResponse((response) => response.url() === profileUrl && response.request().method() === "PATCH");
  try {
    await save.click();
    const request = await sent;
    expect(request.postDataJSON()).toEqual({ name: "Revised Name" });
    expect(await request.headerValue("origin")).toBe(origin);
    expect(await request.headerValue("cookie")).toContain("better-auth.session_token=");
    await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await expect(page.getByText("Profile updated successfully")).toHaveCount(0);
    await name.evaluate((input: HTMLInputElement) => input.form?.requestSubmit());
  } finally {
    release.resolve();
  }

  const response = await received;
  expect(response.status()).toBe(200);
  expect(await response.headerValue("access-control-allow-origin")).toBe(origin);
  expect(await response.headerValue("access-control-allow-credentials")).toBe("true");
  await expect(page.getByRole("status")).toContainText("Profile updated successfully");
  expect(patches).toBe(1);
  await page.unroute(profileUrl);

  await expect(name).toHaveValue("Revised Name");
  const account = page.getByRole("button", { name: "Account for Revised Name" });
  await expect(account).toContainText("RN");
  await account.click();
  await expect(page.getByRole("dialog", { name: "Account for Revised Name" })).toContainText("Revised Name");
  await page.keyboard.press("Escape");

  await page.reload();
  await expect(name).toHaveValue("Revised Name");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");

  await page.getByLabel("Email address").fill(first.email);
  await page.getByLabel("Password", { exact: true }).fill(first.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/chat");
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("link", { name: "Settings" }).click();
  await expect(name).toHaveValue("Revised Name");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");

  await page.getByLabel("Email address").fill(second.email);
  await page.getByLabel("Password", { exact: true }).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/chat");
  await page.goto("/chat/settings");
  await expect(name).toHaveValue("Second User");
  await expect(page.getByLabel("Username", { exact: true })).toHaveValue(second.username);
  await expect(page.getByRole("button", { name: "Account for Second User" })).toContainText("SU");
  await expect(page.getByText("Revised Name")).toHaveCount(0);
});

test("keeps the draft and session when a profile save fails", async ({ page }) => {
  await register(page.request, "Original Name");
  await page.goto("/chat/settings");
  const name = page.getByLabel("Display name", { exact: true });
  const save = page.getByRole("button", { name: "Save changes" });
  const alert = page.getByRole("main").getByRole("alert");

  for (const [status, message] of [
    [400, "Check the information"], [403, "do not have access"],
    [429, "Too many requests"], [503, "temporarily unavailable"],
  ] as const) {
    let attempts = 0;
    await page.route(profileUrl, async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      attempts++;
      await route.fulfill({
        status,
        headers: { "access-control-allow-origin": origin, "access-control-allow-credentials": "true" },
        json: { message: "internal-only error detail" },
      });
    });
    await name.fill(`Draft for ${status}`);
    await save.click();
    await expect(alert).toContainText(message);
    await expect(alert).not.toContainText("internal-only");
    await expect(name).toHaveValue(`Draft for ${status}`);
    await expect(page.getByText("Profile updated successfully")).toHaveCount(0);
    await expect(page).toHaveURL("/chat/settings");
    expect(attempts).toBe(1);
    await page.unroute(profileUrl);
  }

  await page.route(profileUrl, async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    await route.abort();
  });
  await name.fill("Unconfirmed Name");
  await save.click();
  await expect(alert).toContainText("Couldn’t confirm the save");
  await expect(name).toHaveValue("Unconfirmed Name");
  await expect(page.getByText("Profile updated successfully")).toHaveCount(0);
  await page.reload();
  await expect(name).toHaveValue("Original Name");
  await page.unroute(profileUrl);

  const revoked = await page.request.post(`${api}/api/auth/sign-out`, { headers: { Origin: origin } });
  expect(revoked.ok()).toBe(true);
  await name.fill("Expired Session");
  await save.click();
  await expect(page).toHaveURL("/login");
});

test("does not report success if the response times out after the server saves", async ({ page }) => {
  await register(page.request, "Before Timeout");
  await page.goto("/chat/settings");
  const committed = Promise.withResolvers<number>();
  const release = Promise.withResolvers<void>();
  let attempts = 0;
  await page.route(profileUrl, async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();

    attempts++;
    const response = await route.fetch();
    committed.resolve(response.status());
    await release.promise;
    // The browser's request has already timed out.
    await route.abort().catch(() => {});
  });

  const name = page.getByLabel("Display name", { exact: true });
  try {
    await name.fill("Saved Before Timeout");
    await page.getByRole("button", { name: "Save changes" }).click();
    expect(await committed.promise).toBe(200);
    await expect(page.getByRole("main").getByRole("alert"))
      .toContainText("Couldn’t confirm the save", { timeout: 10_000 });
    await expect(page.getByText("Profile updated successfully")).toHaveCount(0);
    await expect(name).toHaveValue("Saved Before Timeout");
    expect(attempts).toBe(1);
  } finally {
    release.resolve();
  }

  await page.reload();
  await expect(name).toHaveValue("Saved Before Timeout");
});
