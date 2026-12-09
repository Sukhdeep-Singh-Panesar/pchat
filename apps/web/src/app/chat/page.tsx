import { redirect } from "next/navigation";

import { SessionUnavailable } from "@/components/session-unavailable";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { verifySession } from "@/lib/server-session";

import { SignOutButton } from "./sign-out-button";

export default async function ChatPage() {
  const verification = await verifySession();

  if (verification.status === "unauthenticated") redirect("/login");

  return (
    <main className="mx-auto grid w-full max-w-lg gap-6 px-6 py-10">
      <header className="flex items-center justify-between gap-4">
        <span className="text-xl font-semibold">PChat</span>
        <ThemeToggle />
      </header>
      <Separator />
      <Card>
        <CardHeader>
          <h1 className="text-xl font-semibold">Chat</h1>
        </CardHeader>
        <CardContent className="grid gap-4">
          {verification.status === "unavailable" ? <SessionUnavailable /> : (
            <>
              <p>Welcome, <strong className="break-words">{verification.name}</strong>.</p>
              <SignOutButton />
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
