import "server-only";

import { headers } from "next/headers";

type SessionVerification =
  | { status: "authenticated"; name: string }
  | { status: "unauthenticated" }
  | { status: "unavailable" };

// Forward the original signed cookie value without sending unrelated frontend cookies.
const sessionCookie = /^(?:__Secure-)?better-auth\.session_token=[^;]+$/;

export async function verifySession(): Promise<SessionVerification> {
  const incoming = (await headers()).get("cookie");
  const cookie = incoming?.split(";").map((part) => part.trim())
    .filter((part) => sessionCookie.test(part)).join("; ");

  if (!cookie) return { status: "unauthenticated" };

  const apiUrl = process.env.AUTH_API_URL ?? process.env.NEXT_PUBLIC_API_URL;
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

    const data: { session?: { id?: unknown }; user?: { name?: unknown } } | null =
      await response.json();
    if (data === null) return { status: "unauthenticated" };
    if (typeof data.session?.id !== "string" || typeof data.user?.name !== "string") {
      return { status: "unavailable" };
    }

    return { status: "authenticated", name: data.user.name };
  } catch {
    return { status: "unavailable" };
  }
}
