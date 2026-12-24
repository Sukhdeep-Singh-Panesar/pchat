import Link from "next/link";

import { PChatBrand } from "@/components/pchat-brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import { SignOutButton } from "@/app/chat/sign-out-button";

import { InitialsAvatar } from "./initials-avatar";
import styles from "./workspace.module.css";

function AccountControl({ name, placement }: { name: string; placement: "rail" | "header" | "tablet" }) {
  return (
    <details className="relative">
      <summary
        aria-label={`Account for ${name}`}
        className={`grid ${placement === "rail" ? "size-8" : "size-11"} cursor-pointer list-none place-items-center rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden`}
      >
        <InitialsAvatar name={name} className="size-8" />
      </summary>
      <div className={`absolute z-10 grid w-56 gap-3 rounded-md border bg-popover p-3 text-sm shadow-md ${
        placement === "rail" ? "bottom-0 left-full" : placement === "header" ? "top-full right-0" : "bottom-full left-0"
      }`}>
        <p className="break-words font-medium">{name}</p>
        <SignOutButton />
      </div>
    </details>
  );
}

function WorkspaceThemeToggle() {
  return <ThemeToggle compact className="size-11 rounded-md border-0" icon={<ThemedArtwork path="/chat/theme" size={20} />} />;
}

function NavigationControl({ item, labeled = false }: { item: "messages" | "discover" | "settings"; labeled?: boolean }) {
  const label = { messages: "Messages", discover: "Discover", settings: "Settings" }[item];
  const icon = <ThemedArtwork path={`/chat/${item}`} size={20} />;
  const className = labeled ? "h-14 min-w-0 flex-col gap-1 rounded-md border-0 text-xs font-normal" : "size-11 rounded-md border-0";

  if (item === "messages") {
    return (
      <Button asChild variant="ghost" className={`${className} bg-selected hover:bg-selected`}>
        <Link href="/chat" prefetch={false} aria-label={label} aria-current="true">
          {icon}
          {labeled && label}
        </Link>
      </Button>
    );
  }

  return (
    <Button
      type="button" variant="ghost" aria-disabled="true"
      aria-label={`${label} (unavailable in demo)`} title={`${label} is unavailable in demo`}
      className={`${className} cursor-not-allowed ${labeled ? "text-muted-foreground" : ""}`}
    >
      {icon}
      {labeled && label}
    </Button>
  );
}

export function DesktopRail({ name }: { name: string }) {
  return (
    <nav aria-label="Workspace navigation" className={`${styles.rail} bg-card`}>
      <Link href="/" aria-label="PChat home" className="grid size-9 place-items-center rounded-md focus-visible:ring-2 focus-visible:ring-ring">
        <ThemedArtwork path="/landing/pchat" size={28.8} />
      </Link>
      <div className="grid gap-3">
        <NavigationControl item="messages" />
        <NavigationControl item="discover" />
      </div>
      <div className="mt-auto grid justify-items-center gap-6">
        <NavigationControl item="settings" />
        <WorkspaceThemeToggle />
        <AccountControl name={name} placement="rail" />
      </div>
    </nav>
  );
}

export function CompactWorkspaceHeader({ name }: { name: string }) {
  return (
    <header className={styles.compactHeader}>
      <PChatBrand variant="mobile" />
      <div className="flex min-w-0 items-center gap-1">
        <span className="text-xs text-muted-foreground">Demo data</span>
        <WorkspaceThemeToggle />
        <AccountControl name={name} placement="header" />
      </div>
    </header>
  );
}

export function CompactWorkspaceNavigation({ name }: { name: string }) {
  return (
    <>
      <nav aria-label="Workspace navigation" className={styles.mobileNav}>
        <NavigationControl item="messages" labeled />
        <NavigationControl item="discover" labeled />
        <NavigationControl item="settings" labeled />
      </nav>
      <nav aria-label="Workspace controls" className={styles.tabletNav}>
        <NavigationControl item="discover" />
        <NavigationControl item="settings" />
        <WorkspaceThemeToggle />
        <AccountControl name={name} placement="tablet" />
      </nav>
    </>
  );
}
