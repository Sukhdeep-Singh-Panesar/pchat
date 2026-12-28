"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { SignOutButton } from "@/app/chat/sign-out-button";
import { ThemePreferences } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CurrentUserProfile } from "@/lib/api/contracts";
import { ApiError } from "@/lib/api/errors";
import { updateCurrentUser } from "@/lib/api/users";

import { InitialsAvatar } from "../initials-avatar";
import { displayNameError } from "./profile-validation";
import styles from "./people.module.css";

function saveError(error: unknown): string {
  if (!(error instanceof ApiError)) return "Couldn’t save your profile. Please try again.";
  if (error.kind === "timeout" || error.kind === "network" || error.kind === "invalid-response") {
    return "Couldn’t confirm the save. Check your profile after refreshing before submitting again.";
  }
  return error.message;
}

export function ProfileSettings({ profile }: { profile: CurrentUserProfile }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const submitting = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [validationError, setValidationError] = useState("");
  const mutation = useMutation({
    mutationFn: (name: string) => updateCurrentUser({ name }),
    networkMode: "always",
  });
  const current = mutation.data ?? profile;
  const error = mutation.error ? saveError(mutation.error) : "";
  const saved = mutation.isSuccess && draft === null;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const name = (draft ?? current.name).trim();
    const validation = displayNameError(name);
    setValidationError(validation ?? "");
    if (validation) return;

    submitting.current = true;
    try {
      await mutation.mutateAsync(name);
      setDraft(null);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.kind === "unauthenticated") {
        queryClient.clear();
        window.location.replace("/login");
      }
    } finally {
      submitting.current = false;
    }
  }

  return (
    <>
      <div className={styles.settings}>
        <h1 className="sr-only lg:hidden">Account settings</h1>
        <div className="col-span-full hidden lg:block">
          <h1 className="text-[28px] leading-9 font-semibold">Your space, your way.</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage your profile and how PChat feels.</p>
        </div>
        <form className="grid min-w-0 gap-5" onSubmit={save} aria-busy={mutation.isPending}>
          <h2 className="hidden text-xl font-semibold lg:block">Profile</h2>
          <div className="flex min-w-0 items-center gap-4">
            <InitialsAvatar name={current.name} className="size-12" />
            <div className="min-w-0">
              <p className="break-words font-medium">{current.name}</p>
              <p className="break-words text-[13px] text-muted-foreground">@{current.username}</p>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="display-name">Display name</Label>
            <Input id="display-name" className="h-11" autoComplete="name" value={draft ?? current.name} readOnly={mutation.isPending} aria-invalid={!!validationError}
              aria-describedby={validationError ? "profile-name-error" : undefined}
              onChange={(event) => { setDraft(event.target.value); setValidationError(""); if (mutation.isError) mutation.reset(); }} />
            {validationError && <p id="profile-name-error" role="alert" className="text-sm text-destructive">{validationError}</p>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="profile-username">Username</Label>
            <Input id="profile-username" className="h-11" value={current.username} readOnly />
            <p className="hidden text-xs text-muted-foreground lg:block">Your public username is read-only.</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="profile-image">Profile image URL</Label>
            <Input id="profile-image" className="h-11" value={current.image ?? ""} placeholder="No image set" readOnly />
            <p className="hidden text-xs text-muted-foreground lg:block">Image editing is unavailable. Your avatar shows initials.</p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="h-11 w-full lg:w-40" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Save changes"}
          </Button>
        </form>
        <div className="grid min-w-0 content-start gap-5">
          <section aria-labelledby="appearance-heading" className="grid gap-5">
            <h2 id="appearance-heading" className="font-medium lg:text-xl lg:font-semibold">Appearance</h2>
            <p className="hidden text-sm text-muted-foreground lg:block">Choose a theme, or match your device.</p>
            <ThemePreferences />
          </section>
          <section className="grid place-items-center gap-5 lg:place-items-start lg:border-t lg:pt-5" aria-label="Account">
            <h2 className="hidden text-xl font-semibold lg:block">Account</h2>
            <p className="hidden text-sm text-muted-foreground lg:block">Sign out of PChat on this device.</p>
            <SignOutButton className="h-11 w-34 border-transparent bg-transparent dark:bg-transparent lg:bg-destructive lg:text-white dark:lg:bg-destructive dark:lg:text-background" />
          </section>
        </div>
      </div>
      {saved && <p role="status" className={styles.confirmation}>✓ Profile updated successfully</p>}
    </>
  );
}
