import "server-only";

import { headers } from "next/headers";

import { selectSessionCookie } from "./auth-cookie";

export function serverApiOrigin(): string | undefined {
  return process.env.AUTH_API_URL ?? process.env.NEXT_PUBLIC_API_URL;
}

export async function incomingSessionCookie(): Promise<string> {
  return selectSessionCookie((await headers()).get("cookie"));
}
