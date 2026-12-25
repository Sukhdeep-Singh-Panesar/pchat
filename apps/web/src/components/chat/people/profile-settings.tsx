"use client";

import { useState, type FormEvent } from "react";

import { SignOutButton } from "@/app/chat/sign-out-button";
import { ThemePreferences } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { InitialsAvatar } from "../initials-avatar";
import { displayNameError } from "./profile-validation";
import styles from "./people.module.css";

export function ProfileSettings({ initialName }: { initialName: string }) {
  const [name, setName] = useState(initialName);
  const [draft, setDraft] = useState(initialName);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = draft.trim();
    const validation = displayNameError(trimmed);
    setError(validation ?? "");
    setSaved(!validation);
    if (!validation) {
      setName(trimmed);
      setDraft(trimmed);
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
        <form className="grid min-w-0 gap-5" onSubmit={save}>
          <h2 className="hidden text-xl font-semibold lg:block">Profile</h2>
          <div className="flex min-w-0 items-center gap-4">
            <InitialsAvatar name={name} className="size-12" />
            <div className="min-w-0">
              <p className="break-words font-medium">{name}</p>
              <p className="text-[13px] text-muted-foreground">Demo profile</p>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="display-name">Display name</Label>
            <Input id="display-name" className="h-11" autoComplete="name" value={draft} aria-invalid={!!error}
              aria-describedby={error ? "profile-name-error" : undefined}
              onChange={(event) => { setDraft(event.target.value); setError(""); setSaved(false); }} />
            {error && <p id="profile-name-error" role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="profile-username">Username</Label>
            <Input id="profile-username" className="h-11" placeholder="Username editing unavailable" disabled />
            <p className="hidden text-xs text-muted-foreground lg:block">Your public username must be unique.</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="profile-image">Profile image URL</Label>
            <Input id="profile-image" className="h-11" placeholder="Image editing unavailable" disabled />
            <p className="hidden text-xs text-muted-foreground lg:block">Initials are shown when no image is set.</p>
          </div>
          <p className="text-xs text-muted-foreground">Demo changes apply to this screen only.</p>
          <Button type="submit" className="h-11 w-full lg:w-40">Save changes</Button>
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
      {saved && <p role="status" className={styles.confirmation}>✓ Demo profile updated locally.</p>}
    </>
  );
}
