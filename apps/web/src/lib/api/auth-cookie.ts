// Preserve the original signed values, including any percent escapes.
const sessionCookie = /^(?:__Secure-)?better-auth\.session_token=[^;]+$/;

export function selectSessionCookie(incoming: string | null): string {
  return incoming?.split(";").map((part) => part.trim())
    .filter((part) => sessionCookie.test(part)).join("; ") ?? "";
}
