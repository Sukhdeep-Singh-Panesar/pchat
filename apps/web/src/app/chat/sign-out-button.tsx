"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({ className = "w-fit" }: { className?: string } = {}) {
  const queryClient = useQueryClient();
  const signingOut = useRef(false);
  const [pending, setPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  async function logout() {
    if (signingOut.current) return;
    signingOut.current = true;
    setPending(true);
    setLogoutError("");

    try {
      const result = await authClient.signOut();
      if (result.error) {
        setLogoutError("We couldn’t sign you out. Please try again.");
      } else {
        queryClient.clear();
        window.location.replace("/login");
        return;
      }
    } catch {
      setLogoutError("We couldn’t reach PChat. Check your connection and try again.");
    }

    signingOut.current = false;
    setPending(false);
  }

  return (
    <>
      {logoutError && <Alert variant="destructive"><AlertDescription>{logoutError}</AlertDescription></Alert>}
      <Button type="button" variant="outline" className={className} disabled={pending} onClick={logout}>
        {pending ? "Signing out…" : "Sign out"}
      </Button>
    </>
  );
}
