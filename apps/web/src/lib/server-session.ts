import "server-only";

import { incomingSessionCookie, serverApiOrigin } from "./api/server-context";

type SessionVerification =
  | { status: "authenticated"; userId: string; name: string }
  | { status: "unauthenticated" }
  | { status: "unavailable" };

export async function verifySession(): Promise<SessionVerification> {
  const cookie = await incomingSessionCookie();

  if (!cookie) return { status: "unauthenticated" };

  const apiUrl = serverApiOrigin();
  if (!apiUrl) return { status: "unavailable" };

  try {
    const url = new URL("/api/auth/get-session", apiUrl);
    // NestJS owns refresh and revocation. A server render cannot relay refreshed cookies.
    url.searchParams.set("disableCookieCache", "true");
    url.searchParams.set("disableRefresh", "true");

    const response = await fetch(url, {
      headers: { cookie, accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });

    if (response.status === 401) return { status: "unauthenticated" };
    if (!response.ok) return { status: "unavailable" };

    const data: { session?: { id?: unknown }; user?: { id?: unknown; name?: unknown } } | null =
      await response.json();
    if (data === null) return { status: "unauthenticated" };
    if (typeof data.session?.id !== "string" || typeof data.user?.id !== "string" || typeof data.user?.name !== "string") {
      return { status: "unavailable" };
    }

    return { status: "authenticated", userId: data.user.id, name: data.user.name };
  } catch {
    return { status: "unavailable" };
  }
}
