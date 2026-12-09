"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { authClient } from "@/lib/auth-client";

export default function ChatPage() {
  const router = useRouter();
  const { data: session, error: sessionError, isPending, isRefetching, refetch } = authClient.useSession();
  const signingOut = useRef(false);
  const [pending, setPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  async function logout() {
    if (signingOut.current) return;
    signingOut.current = true;
    setPending(true);
    setLogoutError("");
    let signedOut = false;

    try {
      const result = await authClient.signOut();
      if (result.error) {
        setLogoutError("We couldn’t sign you out. Please try again.");
        return;
      }

      router.replace("/login");
      signedOut = true;
    } catch {
      setLogoutError("We couldn’t reach PChat. Check your connection and try again.");
    } finally {
      if (!signedOut) {
        signingOut.current = false;
        setPending(false);
      }
    }
  }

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
          {isPending || isRefetching ? (
            <p role="status" className="text-muted-foreground">Checking your session…</p>
          ) : sessionError ? (
            <>
              <Alert variant="destructive"><AlertDescription>We couldn’t verify your session.</AlertDescription></Alert>
              <Button type="button" variant="outline" className="w-fit" onClick={() => void refetch()}>
                Try again
              </Button>
            </>
          ) : !session ? (
            <p><Link href="/login" className="font-medium text-primary underline">Sign in</Link> to continue to chat.</p>
          ) : (
            <>
              <p>Welcome, <strong className="break-words">{session.user.name}</strong>.</p>
              {logoutError && <Alert variant="destructive"><AlertDescription>{logoutError}</AlertDescription></Alert>}
              <Button type="button" variant="outline" className="w-fit" disabled={pending} onClick={logout}>
                {pending ? "Signing out…" : "Sign out"}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
