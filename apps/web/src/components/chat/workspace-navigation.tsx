"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";

import { PChatBrand } from "@/components/pchat-brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import { WorkspacePopover } from "./workspace-popover";

import { SignOutButton } from "@/app/chat/sign-out-button";

import { InitialsAvatar } from "./initials-avatar";
import styles from "./workspace.module.css";

function AccountControl({ name, placement }: { name: string; placement: "rail" | "header" | "tablet" }) {
  return (
    <WorkspacePopover
      label={`Account for ${name}`}
      trigger={<InitialsAvatar name={name} className="size-8" />}
      side={placement === "rail" ? "right" : placement === "tablet" ? "top" : "bottom"}
      compact={placement === "rail"}
      align={placement === "tablet" ? "start" : "end"}
    >
      <p className="break-words px-2 font-medium">{name}</p>
      <Button asChild variant="ghost" className="h-11 w-full">
        <Link href="/chat/settings" prefetch={false}>Settings</Link>
      </Button>
      <SignOutButton className="h-11 w-full" />
    </WorkspacePopover>
  );
}

function WorkspaceThemeToggle() {
  return <ThemeToggle compact className="size-11 rounded-md border-0" icon={<ThemedArtwork path="/chat/theme" size={20} />} />;
}

function NavigationControl({ item, labeled = false }: { item: "messages" | "discover" | "settings"; labeled?: boolean }) {
  const label = { messages: "Messages", discover: "Discover", settings: "Settings" }[item];
  const icon = <ThemedArtwork path={`/chat/${item}`} size={20} />;
  const className = labeled ? "h-14 min-w-0 flex-col gap-1 rounded-md border-0 text-xs font-normal" : "size-11 rounded-md border-0";

  const pathname = usePathname();
  const destination = pathname.startsWith("/chat/discover") ? "discover"
    : pathname === "/chat/settings" ? "settings" : "messages";
  const href = { messages: "/chat", discover: "/chat/discover", settings: "/chat/settings" }[item];
  const active = item === destination;

  return (
    <Button asChild variant="ghost" className={`${className} ${active ? "bg-selected hover:bg-selected" : labeled ? "text-muted-foreground" : ""}`}>
      <Link href={href} prefetch={false} aria-label={label} aria-current={active ? "page" : undefined}>
        {icon}
        {labeled && label}
      </Link>
    </Button>
  );
}

export function BottomWorkspaceNavigation({ className = styles.mobileNav }: { className?: string }) {
  return (
    <nav aria-label="Workspace navigation" className={className}>
      <NavigationControl item="messages" labeled />
      <NavigationControl item="discover" labeled />
      <NavigationControl item="settings" labeled />
    </nav>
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
      <BottomWorkspaceNavigation />
      <nav aria-label="Workspace controls" className={styles.tabletNav}>
        <NavigationControl item="discover" />
        <NavigationControl item="settings" />
        <WorkspaceThemeToggle />
        <AccountControl name={name} placement="tablet" />
      </nav>
    </>
  );
}
