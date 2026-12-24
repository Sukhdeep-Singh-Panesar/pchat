import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { verifySession } from "@/lib/server-session";

// Share verification within a server render. Each protected page also calls this.
export const checkChatSession = cache(async () => {
  const verification = await verifySession();
  if (verification.status === "unauthenticated") redirect("/login");
  return verification;
});
