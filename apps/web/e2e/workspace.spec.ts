import { randomUUID } from "node:crypto";
import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";

async function registerAccount(client: APIRequestContext, name: string) {
  const username = `workspace_${randomUUID().replaceAll("-", "")}`;
  const email = `${username}@example.com`;
  const password = randomUUID();
  const response = await client.post("http://localhost:3201/api/auth/sign-up/email", {
    headers: { Origin: "http://localhost:3200" },
    data: { name, username, email, password },
  });
  expect(response.status()).toBe(200);
  const { user }: { user: { id: string } } = await response.json();
  return { id: user.id, name, username, email, password };
}

function registerForWorkspace(page: Page) {
  return registerAccount(page.request, "Jamie Davis");
}

async function registerParticipant(label = "Maya Chen") {
  const client = await request.newContext();
  try {
    return await registerAccount(client, `${label} ${randomUUID().slice(0, 8)}`);
  } finally {
    await client.dispose();
  }
}

const conversationApi = "http://localhost:3201/conversations";
const webOrigin = "http://localhost:3200";

async function seedConversation(page: Page, userId: string) {
  const response = await page.request.post(`${conversationApi}/direct`, {
    headers: { Origin: webOrigin }, data: { userId },
  });
  expect(response.status()).toBe(201);
  const conversation: { id: string } = await response.json();
  return conversation.id;
}

function waitForCreation(page: Page) {
  return page.waitForResponse((response) =>
    response.url() === `${conversationApi}/direct` && response.request().method() === "POST");
}

test("protects persisted conversation URLs for both participants only", async ({ page, browser }) => {
  const caller = await registerForWorkspace(page);
  const other = await registerParticipant();
  const id = await seedConversation(page, other.id);
  const path = `/chat/${id}`;
  await page.goto(path);
  await expect(page.getByRole("heading", { name: other.name })).toBeVisible();

  const context = await browser.newContext();
  try {
    const visitor = await context.newPage();
    await visitor.goto(path);
    await expect(visitor).toHaveURL("/login");

    await registerAccount(visitor.request, "Unrelated User");
    const blocked = await visitor.goto(path);
    expect(blocked?.status()).toBe(404);
    await expect(visitor.getByRole("heading", { name: "Conversation not found" })).toBeVisible();
    await expect(visitor.getByText(other.name)).toHaveCount(0);

    const logout = await visitor.request.post("http://localhost:3201/api/auth/sign-out", { headers: { Origin: webOrigin } });
    expect(logout.ok()).toBe(true);
    await visitor.goto("/login");
    await visitor.getByLabel("Email address").fill(other.email);
    await visitor.getByLabel("Password", { exact: true }).fill(other.password);
    await visitor.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(visitor).toHaveURL("/chat");
    await visitor.goto(path);
    await expect(visitor.getByRole("heading", { name: caller.name })).toBeVisible();
    await expect(visitor.getByRole("link", { name: caller.name, exact: true })).toHaveAttribute("href", path);
  } finally {
    await context.close();
  }

  const cookie = (await page.context().cookies()).find((entry) => entry.name === "better-auth.session_token");
  if (!cookie) throw new Error("Expected a session cookie");
  await page.getByRole("button", { name: `Account for ${caller.name}` }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await page.context().addCookies([cookie]);
  await page.goto(path);
  await expect(page).toHaveURL("/login");
});

test("filters locally, keeps search across navigation, and handles unknown IDs", async ({ page }) => {
  await registerForWorkspace(page);
  const first = await registerParticipant();
  const second = await registerParticipant("Alex Rivera");
  const id = await seedConversation(page, first.id);
  await seedConversation(page, second.id);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/chat");
  const search = page.getByRole("searchbox", { name: "Search conversations" });
  await search.fill("no matching participant");
  await expect(page.getByRole("status")).toHaveText("No conversations found.");
  await search.fill(`@${first.username.toUpperCase()}`);
  const row = page.getByRole("link", { name: first.name, exact: true });
  await expect(page.getByRole("link", { name: second.name, exact: true })).toHaveCount(0);
  await search.focus();
  await page.keyboard.press("Tab");
  await expect(row).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/chat/${id}`);
  await expect(row).toHaveAttribute("aria-current", "page");
  await expect(search).toHaveValue(`@${first.username.toUpperCase()}`);

  const response = await page.goto("/chat/no-such-conversation");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Conversation not found" })).toBeVisible();
  await page.getByRole("link", { name: "Back to Messages", exact: true }).click();
  await expect(page).toHaveURL("/chat");
});

test("renders responsive list and detail views in both themes", async ({ page }, testInfo) => {
  await registerForWorkspace(page);
  const target = await registerParticipant();
  const id = await seedConversation(page, target.id);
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

      await page.getByRole("link", { name: target.name, exact: true }).click();
      await expect(page).toHaveURL(`/chat/${id}`);
      await expect(detail.getByRole("heading", { name: target.name })).toBeVisible();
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


test("shows an empty history and keeps drafts local to each persisted conversation", async ({ page }) => {
  await registerForWorkspace(page);
  const first = await registerParticipant();
  const second = await registerParticipant("Alex Rivera");
  const firstId = await seedConversation(page, first.id);
  const secondId = await seedConversation(page, second.id);
  await page.setViewportSize({ width: 1280, height: 400 });
  await page.goto(`/chat/${firstId}`);

  const history = page.getByRole("region", { name: "Message history" });
  const sidebar = page.getByRole("complementary", { name: "Conversations" });
  const composer = page.getByRole("textbox", { name: "Message", exact: true });
  const send = page.getByRole("button", { name: "Send message" });
  await expect(history).toHaveText("No messages yet.");
  await expect(history.getByRole("listitem")).toHaveCount(0);
  await composer.fill("First line\nSecond line");
  await expect(composer).toHaveValue("First line\nSecond line");
  await expect(send).toBeEnabled();

  await sidebar.getByRole("link", { name: second.name, exact: true }).click();
  await expect(page).toHaveURL(`/chat/${secondId}`);
  await expect(history).toHaveText("No messages yet.");
  await expect(composer).toHaveValue("");
  await sidebar.getByRole("link", { name: first.name, exact: true }).click();
  await expect(composer).toHaveValue("");

  await page.setViewportSize({ width: 320, height: 700 });
  await composer.fill(`First line\n${"unbroken".repeat(60)}\nLast line`);
  await expect(send).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("sends persisted messages, retries with the same id, and loads older history without duplicates", async ({ page, browser }) => {
  const caller = await registerForWorkspace(page);
  const participant = await registerParticipant("Messaging Participant");
  const conversationId = await seedConversation(page, participant.id);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/chat/${conversationId}`);

  const history = page.getByRole("region", { name: "Message history" });
  const composer = page.getByRole("textbox", { name: "Message", exact: true });
  const send = page.getByRole("button", { name: "Send message" });
  await expect(history).toHaveText("No messages yet.");
  let rejectedRequestCount = 0;
  await page.route(`${conversationApi}/${conversationId}/messages`, async (route) => {
    rejectedRequestCount += 1;
    await route.continue();
  });
  await composer.fill("😀".repeat(2_001));
  await send.click();
  await expect(page.getByText("Messages can contain up to 2,000 characters.", { exact: true })).toBeVisible();
  expect(rejectedRequestCount).toBe(0);
  await page.unroute(`${conversationApi}/${conversationId}/messages`);
  await composer.fill("Hello from the browser 👋");
  const firstSend = page.waitForResponse((response) =>
    response.url() === `${conversationApi}/${conversationId}/messages` && response.request().method() === "POST");
  await composer.press("Enter");
  const sent = await firstSend;
  expect(sent.status()).toBe(201);
  expect(sent.request().postDataJSON()).toEqual({
    content: "Hello from the browser 👋",
    clientMessageId: expect.any(String),
  });
  expect(Object.keys(sent.request().postDataJSON()).sort()).toEqual(["clientMessageId", "content"]);
  expect(await sent.request().headerValue("origin")).toBe(webOrigin);
  expect(await sent.request().headerValue("cookie")).toContain("better-auth.session_token=");
  await expect(history.getByRole("listitem")).toHaveCount(1);
  await expect(history.locator('[data-direction="outgoing"]')).toContainText("Hello from the browser 👋");
  await expect(composer).toHaveValue("");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole("link", { name: participant.name, exact: true })).toContainText("You: Hello from the browser 👋");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(history.locator('[data-direction="outgoing"]')).toContainText("Hello from the browser 👋");

  const retryBodies: { content: string; clientMessageId: string }[] = [];
  let attempts = 0;
  await page.route(`${conversationApi}/${conversationId}/messages`, async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    retryBodies.push(route.request().postDataJSON());
    attempts += 1;
    if (attempts === 1) await route.abort("failed");
    else await route.continue();
  });
  await composer.fill("Retry this exact message");
  await composer.press("Enter");
  await expect(page.getByText(/couldn’t confirm whether this message was sent/)).toBeVisible();
  await expect(composer).toHaveValue("Retry this exact message");
  await send.click();
  await expect(history.getByText("Retry this exact message")).toBeVisible();
  expect(retryBodies).toHaveLength(2);
  expect(retryBodies[1]).toEqual(retryBodies[0]);
  await page.unroute(`${conversationApi}/${conversationId}/messages`);

  const otherPage = await browser.newPage();
  try {
    await otherPage.goto("/login");
    await otherPage.getByLabel("Email address").fill(participant.email);
    await otherPage.getByLabel("Password", { exact: true }).fill(participant.password);
    await otherPage.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(otherPage).toHaveURL("/chat");
    await otherPage.goto(`/chat/${conversationId}`);
    const incomingHistory = otherPage.getByRole("region", { name: "Message history" });
    await expect(incomingHistory.getByText("Hello from the browser 👋", { exact: true })).toBeVisible();
    await expect(incomingHistory.getByText("Retry this exact message", { exact: true })).toBeVisible();
  } finally {
    await otherPage.close();
  }

  const olderParticipant = await registerParticipant("History Participant");
  const olderConversation = await seedConversation(page, olderParticipant.id);
  for (let index = 0; index < 31; index += 1) {
    const response = await page.request.post(`${conversationApi}/${olderConversation}/messages`, {
      headers: { Origin: webOrigin },
      data: { content: `History message ${index}`, clientMessageId: randomUUID() },
    });
    expect(response.status()).toBe(201);
  }
  await page.goto(`/chat/${olderConversation}`);
  const olderHistory = page.getByRole("region", { name: "Message history" });
  await expect(olderHistory.getByRole("listitem")).toHaveCount(30);
  await page.getByRole("button", { name: "Load older messages" }).click();
  await expect(olderHistory.getByRole("listitem")).toHaveCount(31);
  await expect(olderHistory.getByText("History message 0")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(composer).toBeInViewport();
  expect(caller.id).not.toBe(participant.id);
});

test("protects all people and settings routes", async ({ page }) => {
  for (const path of ["/chat/discover", `/chat/discover/${randomUUID()}`, "/chat/settings", "/chat/new"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
  }
});

test("searches registered users and navigates to guarded public profiles", async ({ page }) => {
  const caller = await registerForWorkspace(page);
  const target = await registerParticipant();
  await page.goto("/chat");
  await page.getByRole("link", { name: "Discover", exact: true }).click();
  await expect(page.getByRole("link", { name: "Discover", exact: true })).toHaveAttribute("aria-current", "page");
  const search = page.getByRole("searchbox", { name: "Search by name or username" });
  const people = page.getByRole("list", { name: "People on PChat" });
  const submit = async (term: string) => {
    await search.fill(term);
    await search.press("Enter");
  };
  await expect(page.getByRole("status")).toContainText("Search by name or username");
  await expect(people).toHaveCount(0);
  await submit("a");
  await expect(page.getByRole("search").getByRole("alert")).toContainText("2–80");
  await submit(caller.username);
  await expect(page.getByRole("status")).toContainText("No one found");
  await submit(`  ${target.name.toUpperCase().replaceAll(" ", "   ")}  `);
  await expect(people.getByRole("listitem")).toHaveCount(1);
  await submit(` @ ${target.username.toUpperCase()} `);
  await expect(people.getByRole("link", { name: `${target.name} @${target.username}` })).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toBeFocused();
  await expect(people).toHaveCount(0);
  await submit(target.username);
  await people.getByRole("link", { name: `${target.name} @${target.username}` }).click();
  await expect(page).toHaveURL(`/chat/discover/${target.id}`);
  await expect(page.getByRole("heading", { name: target.name })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: target.name })).toBeVisible();
  await expect(page.getByText(target.email)).toHaveCount(0);

  const fromProfile = waitForCreation(page);
  await page.getByRole("button", { name: "Start conversation", exact: true }).click();
  const created = await fromProfile;
  expect(created.status()).toBe(201);
  expect(created.request().postDataJSON()).toEqual({ userId: target.id });
  expect(await created.request().headerValue("origin")).toBe(webOrigin);
  expect(await created.request().headerValue("cookie")).toContain("better-auth.session_token=");
  expect(await created.headerValue("access-control-allow-origin")).toBe(webOrigin);
  expect(await created.headerValue("access-control-allow-credentials")).toBe("true");
  const { id }: { id: string } = await created.json();
  await expect(page).toHaveURL(`/chat/${id}`);
  await expect(page.getByRole("link", { name: target.name, exact: true })).toHaveAttribute("aria-current", "page");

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
  await expect(page).toHaveURL(`/chat/discover/${target.id}`);
  await page.goBack();
  await expect(page).toHaveURL(`/chat/${id}`);

  await page.goto("/chat/discover");
  await submit(target.username);
  const fromDiscover = waitForCreation(page);
  await page.getByRole("button", { name: `Start conversation with ${target.name}` }).click();
  const reused = await fromDiscover;
  expect(reused.status()).toBe(200);
  expect((await reused.json()).id).toBe(id);
  await expect(page).toHaveURL(`/chat/${id}`);
  await page.reload();
  await expect(page.getByRole("heading", { name: target.name })).toBeVisible();

  await page.getByRole("button", { name: `Account for ${caller.name}` }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await page.getByLabel("Email address").fill(caller.email);
  await page.getByLabel("Password", { exact: true }).fill(caller.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/chat");
  await expect(page.getByRole("link", { name: target.name, exact: true })).toHaveAttribute("href", `/chat/${id}`);

  await page.goto(`/chat/discover/${caller.id}`);
  await expect(page.getByRole("heading", { name: caller.name })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start conversation" })).toHaveCount(0);
  const self = await page.request.post(`${conversationApi}/direct`, {
    headers: { Origin: webOrigin }, data: { userId: caller.id },
  });
  expect(self.status()).toBe(400);
  for (const id of ["unknown", "me", "search", randomUUID()]) {
    await page.goto(`/chat/discover/${id}`);
    await expect(page.getByRole("heading", { name: "Profile not found" })).toBeVisible();
  }
});

test("picks a registered participant, validates a persisted display name and switches themes", async ({ page }) => {
  await registerForWorkspace(page);
  const target = await registerParticipant();
  await page.goto("/chat");
  await page.getByRole("link", { name: "New conversation", exact: true }).first().click();
  await expect(page.getByRole("dialog", { name: "New conversation" })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search by name or username" });
  await search.fill(target.username);
  await search.press("Enter");
  await page.getByRole("button", { name: `${target.name} @${target.username}` }).click();
  const posted = waitForCreation(page);
  await page.getByRole("button", { name: "Open conversation" }).click();
  const response = await posted;
  expect(response.status()).toBe(201);
  const { id }: { id: string } = await response.json();
  await expect(page).toHaveURL(`/chat/${id}`);
  await expect(page.getByRole("link", { name: target.name, exact: true })).toBeVisible();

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
  const target = await registerParticipant();
  const id = await seedConversation(page, target.id);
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
      const discovery = page.getByRole("searchbox");
      await discovery.fill(target.username);
      await discovery.press("Enter");
      await expect(page.getByRole("link", { name: `${target.name} @${target.username}` })).toBeVisible();
      await capture(`discover-${suffix}`);
      await page.goto("/chat/new");
      await expect(page.getByRole("dialog", { name: "New conversation" })).toBeVisible();
      const search = page.getByRole("searchbox", { name: "Search by name or username" });
      await search.fill(target.username);
      await search.press("Enter");
      await page.getByRole("button", { name: `${target.name} @${target.username}` }).click();
      await capture(`new-${suffix}`);
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL("/chat");
      await page.goto(`/chat/discover/${target.id}`);
      await capture(`profile-${suffix}`);
      await page.goto("/chat/settings");
      await page.getByRole("button", { name: theme === "light" ? "Light" : "Dark", exact: true }).click();
      await capture(`settings-${suffix}`);
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByRole("status")).toContainText("Profile updated successfully");
      await page.getByRole("button", { name: "Save changes" }).blur();
      await capture(`updated-${suffix}`);
      await page.getByRole("button", { name: "System", exact: true }).click();
      await page.goto(`/chat/${id}`);
      await page.getByRole("button", { name: "Conversation options" }).click();
      await capture(`menu-${suffix}`);
    }
  }
});


test("normalises discovery searches before validating Unicode length", async ({ page }) => {
  await registerForWorkspace(page);
  const target = await registerParticipant();
  await page.goto("/chat/discover");
  const form = page.getByRole("search");
  const search = form.getByRole("searchbox");
  const people = page.getByRole("list", { name: "People on PChat" });
  const alert = form.getByRole("alert");

  for (const term of [" \t@ ", "@a", "   ", "@😀", "😀".repeat(81), "ma\0ya"]) {
    await search.fill(` @  ${target.name.toUpperCase().replaceAll(" ", "   ")} `);
    await search.press("Enter");
    await expect(people.getByRole("listitem")).toHaveCount(1);
    await expect(page.getByRole("status")).toHaveText("1 matching person");

    await search.fill(term);
    await search.press("Enter");
    await expect(alert).toContainText("2–80");
    await expect(people).toHaveCount(0);
    await expect(search).toHaveAttribute("aria-invalid", "true");
  }

  for (const term of ["@😀界", `@ ${"😀".repeat(80)}`, target.name.replace(" ", " ".repeat(81))]) {
    await search.fill(term);
    await search.press("Enter");
    await expect(alert).toHaveCount(0);
    await expect(page.getByRole("status")).toBeAttached();
  }

  await expect(people.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Clear search" }).press("Enter");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(people).toHaveCount(0);
});

test("invalid or cleared picker searches discard the selected participant", async ({ page }, testInfo) => {
  await registerForWorkspace(page);
  const target = await registerParticipant();
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/chat/new");
  const dialog = page.getByRole("dialog", { name: "New conversation" });
  const search = dialog.getByRole("searchbox");
  const result = dialog.getByRole("button", { name: `${target.name} @${target.username}` });
  const open = dialog.getByRole("button", { name: "Open conversation" });

  await expect(dialog.getByRole("button", { name: "Close new conversation" })).toBeFocused();
  for (const invalid of ["@", "@a"]) {
    await search.fill(`  @${target.username.toUpperCase()}  `);
    await search.press("Enter");
    await result.press("Space");
    await expect(open).toBeEnabled();

    await search.fill(invalid);
    await search.press("Enter");
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(result).toHaveCount(0);
    await expect(open).toHaveCount(0);
  }
  await page.screenshot({ path: testInfo.outputPath("invalid-picker-320.png") });
  await dialog.getByRole("button", { name: "Clear search" }).press("Enter");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(dialog.getByRole("status")).toHaveText("Search by name or username to find people on PChat.");
  await expect(open).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close new conversation" }).focus();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/chat");
});

test("cancels superseded search, shows loading and retries a failed request", async ({ page }) => {
  await registerForWorkspace(page);
  const slow = await registerParticipant("Slow Result");
  const fast = await registerParticipant("Fast Result");
  const searchRoute = "**/users/search?*";
  const release = Promise.withResolvers<void>();
  const oldResponse = Promise.withResolvers<void>();
  let fastAttempts = 0;
  await page.route(searchRoute, async (route) => {
    const term = new URL(route.request().url()).searchParams.get("q");
    if (term === slow.username) {
      const response = await route.fetch();
      oldResponse.resolve();
      await release.promise;
      await route.fulfill({ response }).catch(() => {});
      return;
    }
    if (term === fast.username && ++fastAttempts === 1) {
      await route.fulfill({
        status: 503,
        headers: {
          "access-control-allow-origin": "http://localhost:3200",
          "access-control-allow-credentials": "true",
        },
        json: { message: "internal backend detail" },
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/chat/discover");
  const search = page.getByRole("searchbox");
  const failed = page.waitForEvent("requestfailed", {
    predicate: (req) => new URL(req.url()).searchParams.get("q") === slow.username,
  });
  try {
    await search.fill(slow.username);
    await search.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Searching people…");
    await oldResponse.promise;
    await search.fill(fast.username);
    await search.press("Enter");
    await failed;
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("PChat is temporarily unavailable.");
    expect(fastAttempts).toBe(1);
    await page.getByRole("button", { name: "Retry search" }).click();
    await expect(page.getByRole("link", { name: `${fast.name} @${fast.username}` })).toBeVisible();
  } finally {
    release.resolve();
  }
  await expect(page.getByText(slow.name, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("list", { name: "People on PChat" }).getByRole("listitem")).toHaveCount(1);
  expect(fastAttempts).toBe(2);
});

test("does not reuse search results or conversations after signing into a different account", async ({ page }) => {
  await registerForWorkspace(page);
  const other = await registerParticipant();
  const existingContact = await registerParticipant("Existing Contact");
  await seedConversation(page, existingContact.id);
  await page.goto("/chat/discover");
  const search = page.getByRole("searchbox", { name: "Search by name or username" });
  await search.fill(other.username);
  await search.press("Enter");
  await expect(page.getByRole("link", { name: `${other.name} @${other.username}` })).toBeVisible();

  await page.getByRole("button", { name: "Account for Jamie Davis" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await page.getByLabel("Email address").fill(other.email);
  await page.getByLabel("Password", { exact: true }).fill(other.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/chat");
  const sidebar = page.getByRole("complementary", { name: "Conversations" });
  await expect(sidebar.getByRole("status")).toHaveText("No conversations yet.");
  await expect(sidebar.getByRole("link", { name: existingContact.name, exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Discover", exact: true }).click();
  await expect(page).toHaveURL("/chat/discover");
  await expect(page.getByRole("list", { name: "People on PChat" })).toHaveCount(0);
  await search.fill(other.username);
  await search.press("Enter");
  await expect(page.getByRole("status")).toContainText("No one found");
});

test("distinguishes loading, failed and empty conversation lists", async ({ page }, testInfo) => {
  await registerForWorkspace(page);
  const release = Promise.withResolvers<void>();
  let attempts = 0;
  await page.route(conversationApi, async (route) => {
    if (++attempts === 1) {
      await release.promise;
      await route.fulfill({
        status: 503,
        headers: { "access-control-allow-origin": webOrigin, "access-control-allow-credentials": "true" },
        json: { message: "private backend detail" },
      });
    } else {
      await route.continue();
    }
  });
  await page.goto("/chat");
  const sidebar = page.getByRole("complementary", { name: "Conversations" });
  try {
    await expect(sidebar.getByRole("status")).toHaveText("Loading conversations…");
  } finally {
    release.resolve();
  }
  await expect(sidebar.getByRole("alert")).toHaveText("PChat is temporarily unavailable.");
  expect(attempts).toBe(1);
  await sidebar.getByRole("button", { name: "Retry conversations" }).click();
  await expect(sidebar.getByRole("status")).toHaveText("No conversations yet.");
  await page.screenshot({ path: testInfo.outputPath("conversation-list-empty.png") });
  expect(attempts).toBe(2);
});

test("hands off a timed-out creation to a deliberate retry without duplicate writes", async ({ page }) => {
  await registerForWorkspace(page);
  const target = await registerParticipant();
  const profileUrl = `/chat/discover/${target.id}`;
  await page.goto(profileUrl);

  const start = page.getByRole("button", { name: "Start conversation", exact: true });
  const committed = Promise.withResolvers<{ status: number; id: string }>();
  const release = Promise.withResolvers<void>();
  let attempts = 0;
  await page.route(`${conversationApi}/direct`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    attempts++;
    if (attempts === 1) {
      await route.fulfill({
        status: 403,
        headers: { "access-control-allow-origin": webOrigin, "access-control-allow-credentials": "true" },
        json: { message: "private backend detail" },
      });
    } else if (attempts === 2) {
      const response = await route.fetch();
      committed.resolve({ status: response.status(), id: (await response.json()).id });
      await release.promise;
      await route.abort().catch(() => {});
    } else {
      await route.continue();
    }
  });

  await start.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("You do not have access to this action.");
  await expect(page).toHaveURL(profileUrl);
  expect(attempts).toBe(1);

  let saved: { status: number; id: string };
  try {
    await start.click();
    const pending = page.getByRole("button", { name: "Opening conversation…" });
    await expect(pending).toBeDisabled();
    await pending.evaluate((button: HTMLButtonElement) => button.click());
    saved = await committed.promise;
    expect(saved.status).toBe(201);
    await expect(page.getByRole("main").getByRole("alert"))
      .toContainText("Couldn’t confirm the conversation", { timeout: 10_000 });
    await expect(page).toHaveURL(profileUrl);
    expect(attempts).toBe(2);
  } finally {
    release.resolve();
  }

  const retried = waitForCreation(page);
  await start.click();
  const response = await retried;
  expect(response.status()).toBe(200);
  expect((await response.json()).id).toBe(saved.id);
  await expect(page).toHaveURL(`/chat/${saved.id}`);
  await expect(page.getByRole("link", { name: target.name, exact: true })).toHaveAttribute("href", `/chat/${saved.id}`);
  expect(attempts).toBe(3);


});


test("delivers real-time messages between participants without duplicates", async ({ page, browser }) => {
  const caller = await registerForWorkspace(page);
  const participant = await registerParticipant("Realtime Participant");
  const conversationId = await seedConversation(page, participant.id);
  const path = `/chat/${conversationId}`;

  const otherPage = await browser.newPage();

  try {
    const senderSocket = page.waitForEvent("websocket", {
      predicate: (socket) => socket.url().includes("/socket.io/"),
    });

    await page.goto(path);
    await senderSocket;

    await otherPage.goto("/login");
    await otherPage.getByLabel("Email address").fill(participant.email);
    await otherPage.getByLabel("Password", { exact: true }).fill(participant.password);
    await otherPage.getByRole("button", {
      name: "Sign in",
      exact: true,
    }).click();

    await expect(otherPage).toHaveURL("/chat");

    const recipientSocket = otherPage.waitForEvent("websocket", {
      predicate: (socket) => socket.url().includes("/socket.io/"),
    });

    await otherPage.goto(path);
    const socket = await recipientSocket;

    const senderHistory = page.getByRole("region", {
      name: "Message history",
    });

    const recipientHistory = otherPage.getByRole("region", {
      name: "Message history",
    });

    await expect(senderHistory).toHaveText("No messages yet.");
    await expect(recipientHistory).toHaveText("No messages yet.");

    const incomingFrame = socket.waitForEvent("framereceived", {
      predicate: (frame) =>
          frame.payload.toString().includes("message:created") &&
          frame.payload.toString().includes("Hello in real time"),
    });

    const composer = page.getByRole("textbox", {
      name: "Message",
      exact: true,
    });

    await composer.fill("Hello in real time");
    await composer.press("Enter");

    await incomingFrame;

    await expect(
        recipientHistory.getByText("Hello in real time", { exact: true }),
    ).toBeVisible();

    await expect(composer).toHaveValue("");

    await expect(senderHistory.getByRole("listitem")).toHaveCount(1);
    await expect(recipientHistory.getByRole("listitem")).toHaveCount(1);

    const recipientComposer = otherPage.getByRole("textbox", {
      name: "Message",
      exact: true,
    });

    await recipientComposer.fill("Real-time reply");
    await recipientComposer.press("Enter");

    await expect(
        senderHistory.getByText("Real-time reply", { exact: true }),
    ).toBeVisible();

    await expect(recipientComposer).toHaveValue("");

    await expect(senderHistory.getByRole("listitem")).toHaveCount(2);
    await expect(recipientHistory.getByRole("listitem")).toHaveCount(2);

    expect(caller.id).not.toBe(participant.id);
  } finally {
    await otherPage.close();
  }
});

