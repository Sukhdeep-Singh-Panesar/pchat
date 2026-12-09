import { redirect } from "next/navigation";

import { SessionUnavailable } from "@/components/session-unavailable";
import { verifySession } from "@/lib/server-session";

import { AuthForm } from "./auth-form";

export async function AuthEntry({ mode }: { mode: "login" | "register" }) {
  const verification = await verifySession();

  if (verification.status === "authenticated") redirect("/chat");
  if (verification.status === "unavailable") return <SessionUnavailable />;

  return <AuthForm mode={mode} />;
}
