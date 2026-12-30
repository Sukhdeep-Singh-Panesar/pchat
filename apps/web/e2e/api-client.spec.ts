import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

import { selectSessionCookie } from "../src/lib/api/auth-cookie";
import { browserRequest } from "../src/lib/api/browser";
import { isPublicUserProfile } from "../src/lib/api/contracts";
import { createDirectConversation, getConversation, listConversations } from "../src/lib/api/conversations";
import { getConversationMessages, sendConversationMessage } from "../src/lib/api/messages";
import { requestJson } from "../src/lib/api/transport";
import { getCurrentUser, getPublicUser, searchUsers, updateCurrentUser } from "../src/lib/api/users";

const apiOrigin = "http://localhost:3201";
const webOrigin = "http://localhost:3200";
const realFetch = globalThis.fetch;
const originalOrigin = process.env.NEXT_PUBLIC_API_URL;
const profile = { id: "participant", name: "Jamie Lee", username: "jamie", image: null };
const conversation = {
  id: "conversation",
  createdAt: "2026-12-23T15:30:00.000Z",
  updatedAt: "2026-12-23T15:30:00.000Z",
  participant: profile,
  latestMessage: null,
};
const message = {
  id: "message",
  conversationId: "conversation",
  senderId: "viewer",
  content: "Hello!",
  createdAt: "2026-12-23T15:31:00.000Z",
};

test.beforeEach(() => { process.env.NEXT_PUBLIC_API_URL = apiOrigin; });
test.afterEach(() => {
  globalThis.fetch = realFetch;
  if (originalOrigin === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = originalOrigin;
});

test("selects only the original signed session cookie names and values", () => {
  const secure = "__Secure-better-auth.session_token=signed%2Bvalue%3D%3D";
  const local = "better-auth.session_token=original.signature%2F";
  expect(selectSessionCookie(`theme=dark; ${secure}; unrelated=value`)).toBe(secure);
  expect(selectSessionCookie(`better-auth.session_data=cache; ${local}; session_token=wrong`)).toBe(local);
  expect(selectSessionCookie("x-better-auth.session_token=wrong; better-auth.session_token=")).toBe("");
  expect(selectSessionCookie(null)).toBe("");
});

test("encodes search and path parameters and lets the browser manage credentials and Origin", async () => {
  const q = "Maya & 50% # café😀";
  globalThis.fetch = async (input, init) => {
    expect(String(input)).toBe(`${apiOrigin}/users/search?q=Maya+%26+50%25+%23+caf%C3%A9%F0%9F%98%80`);
    expect(init).toMatchObject({ method: "GET", credentials: "include", cache: "no-store", redirect: "error" });
    const headers = new Headers(init?.headers);
    expect(headers.get("accept")).toBe("application/json");
    expect(headers.has("cookie")).toBe(false);
    expect(headers.has("origin")).toBe(false);
    return Response.json([profile]);
  };
  await expect(searchUsers(browserRequest, q)).resolves.toEqual([profile]);

  globalThis.fetch = async (input) => {
    expect(String(input)).toBe(`${apiOrigin}/conversations/a%2Fb%3Fx%23y`);
    return Response.json(conversation);
  };
  await expect(getConversation(browserRequest, "a/b?x#y")).resolves.toEqual(conversation);
  await expect(getConversation(browserRequest, "..")).rejects.toMatchObject({ kind: "validation" });
  globalThis.fetch = async (input) => {
    expect(String(input)).toBe(`${apiOrigin}/users/a%2Fb%3Fx%23y`);
    return Response.json(profile);
  };
  await expect(getPublicUser(browserRequest, "a/b?x#y")).resolves.toEqual(profile);
  for (const reserved of ["me", "SEARCH", ".."]) {
    await expect(getPublicUser(browserRequest, reserved)).rejects.toMatchObject({ kind: "validation" });
  }
  await expect(browserRequest("//other.example/users/me", isPublicUserProfile))
    .rejects.toMatchObject({ kind: "configuration" });
});

test("projects mutation bodies and validates both direct conversation success statuses", async () => {
  globalThis.fetch = async (input, init) => {
    expect(String(input)).toBe(`${apiOrigin}/users/me`);
    expect(init).toMatchObject({ method: "PATCH", credentials: "include", body: '{"name":"Jamie Lee"}' });
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    return Response.json(profile);
  };
  const profileUpdate = { name: "Jamie Lee", currentUserId: "must-not-be-sent" };
  await expect(updateCurrentUser(profileUpdate)).resolves.toEqual(profile);

  for (const status of [200, 201]) {
    let calls = 0;
    globalThis.fetch = async (input, init) => {
      calls += 1;
      expect(String(input)).toBe(`${apiOrigin}/conversations/direct`);
      expect(init).toMatchObject({ method: "POST", credentials: "include", body: '{"userId":"participant"}' });
      expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
      return Response.json(conversation, { status });
    };
    const create = { userId: profile.id, currentUserId: "must-not-be-sent" };
    await expect(createDirectConversation(create)).resolves.toEqual(conversation);
    expect(calls).toBe(1);
  }
});

test("builds cursor history requests and sends only the idempotent message body", async () => {
  globalThis.fetch = async (input, init) => {
    expect(String(input)).toBe(`${apiOrigin}/conversations/conversation/messages?before=cursor+%2F%26`);
    expect(init).toMatchObject({ method: "GET", credentials: "include" });
    return Response.json({ messages: [message], nextCursor: null });
  };
  await expect(getConversationMessages(browserRequest, "conversation", "cursor /&")).resolves.toEqual({
    messages: [message], nextCursor: null,
  });

  globalThis.fetch = async (input, init) => {
    expect(String(input)).toBe(`${apiOrigin}/conversations/conversation/messages`);
    expect(init).toMatchObject({ method: "POST", credentials: "include", body: JSON.stringify({
      content: "Hello!", clientMessageId: "12345678-1234-4234-8234-123456789abc",
    }) });
    return Response.json(message, { status: 201 });
  };
  await expect(sendConversationMessage("conversation", "Hello!", "12345678-1234-4234-8234-123456789abc"))
    .resolves.toEqual(message);

  for (const status of [200, 201]) {
    globalThis.fetch = async () => Response.json(message, { status });
    await expect(sendConversationMessage("conversation", "Hello!", "12345678-1234-4234-8234-123456789abc"))
      .resolves.toEqual(message);
  }

  globalThis.fetch = async () => Response.json({ messages: [{ ...message, email: "private@example.test" }], nextCursor: null });
  await expect(getConversationMessages(browserRequest, "conversation")).rejects.toMatchObject({ kind: "invalid-response" });
});

test("classifies HTTP errors without exposing their bodies", async () => {
  for (const [status, kind] of [
    [400, "validation"], [401, "unauthenticated"], [403, "forbidden"], [404, "not-found"],
    [409, "conflict"], [415, "unsupported-media-type"], [429, "rate-limited"], [503, "backend"],
    [418, "http"],
  ] as const) {
    globalThis.fetch = async () => Response.json({ message: "internal details" }, { status });
    await expect(getCurrentUser(browserRequest)).rejects.toMatchObject({ kind, status });
    await expect(getCurrentUser(browserRequest)).rejects.not.toThrow("internal details");
  }
});

test("rejects malformed JSON, unexpected profiles and invalid nested conversation data", async () => {
  for (const response of [
    new Response("{", { headers: { "content-type": "application/json" } }),
    new Response(JSON.stringify(profile)),
    Response.json({ ...profile, email: "private@example.test" }),
    Response.json({ ...profile, image: false }),
    Response.json(null),
  ]) {
    globalThis.fetch = async () => response;
    await expect(getCurrentUser(browserRequest)).rejects.toMatchObject({ kind: "invalid-response", status: 200 });
  }

  globalThis.fetch = async () => Response.json([{ ...conversation, createdAt: "invalid date" }]);
  await expect(listConversations(browserRequest)).rejects.toMatchObject({ kind: "invalid-response", status: 200 });
  globalThis.fetch = async () => Response.json([{ ...conversation, participant: [] }]);
  await expect(listConversations(browserRequest)).rejects.toMatchObject({ kind: "invalid-response", status: 200 });
});

function pendingUntilAbort(signal: AbortSignal) {
  return new Promise<Response>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

test("distinguishes network failure, timeout, and caller cancellation", async () => {
  globalThis.fetch = async () => { throw new TypeError("private network details"); };
  await expect(getCurrentUser(browserRequest)).rejects.toMatchObject({ kind: "network" });

  globalThis.fetch = async (_input, init) => pendingUntilAbort(init!.signal!);
  await expect(requestJson(apiOrigin, "/users/me", isPublicUserProfile, {}, {}, 10))
    .rejects.toMatchObject({ kind: "timeout" });

  const controller = new AbortController();
  const pending = getCurrentUser(browserRequest, controller.signal);
  controller.abort();
  await expect(pending).rejects.toMatchObject({ kind: "cancelled" });

  globalThis.fetch = async () => { throw new Error("Cancelled requests must not start"); };
  await expect(getCurrentUser(browserRequest, controller.signal)).rejects.toMatchObject({ kind: "cancelled" });
});

async function register(request: APIRequestContext, label: string) {
  const username = `api_${randomUUID().replaceAll("-", "")}`;
  const response = await request.post(`${apiOrigin}/api/auth/sign-up/email`, {
    headers: { Origin: webOrigin },
    data: { name: label, username, email: `${username}@example.test`, password: randomUUID() },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  return {
    username,
    cookie: (await request.storageState()).cookies.map(({ name, value }) => `${name}=${value}`).join("; "),
  };
}

test("matches all seven NestJS contracts using the isolated database", async ({ playwright }) => {
  const callerRequest = await playwright.request.newContext();
  const participantRequest = await playwright.request.newContext();
  try {
    const caller = await register(callerRequest, "API Client Caller");
    const participant = await register(participantRequest, "API Client Participant");

    // The Node test runner has no browser cookie jar. Supply its test-only
    // request context here while exercising the actual helpers and live API.
    const statuses: number[] = [];
    globalThis.fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set("cookie", selectSessionCookie(caller.cookie));
      headers.set("origin", webOrigin);
      const response = await realFetch(input, { ...init, headers });
      statuses.push(response.status);
      return response;
    };

    await expect(getCurrentUser(browserRequest)).resolves.toMatchObject({ username: caller.username });
    await expect(updateCurrentUser({ name: "  Updated API Client Caller  " }))
      .resolves.toMatchObject({ name: "Updated API Client Caller" });
    const matches = await searchUsers(browserRequest, participant.username);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({ username: participant.username });

    await expect(getPublicUser(browserRequest, matches[0].id)).resolves.toEqual(matches[0]);

    const created = await createDirectConversation({ userId: matches[0].id });
    expect(statuses.at(-1)).toBe(201);
    await expect(createDirectConversation({ userId: matches[0].id })).resolves.toEqual(created);
    expect(statuses.at(-1)).toBe(200);
    await expect(getConversation(browserRequest, created.id)).resolves.toEqual(created);
    await expect(listConversations(browserRequest)).resolves.toEqual([created]);
  } finally {
    await callerRequest.dispose();
    await participantRequest.dispose();
  }
});
