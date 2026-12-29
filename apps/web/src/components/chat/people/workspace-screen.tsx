import Link from "next/link";
import type { ReactNode } from "react";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import { BottomWorkspaceNavigation } from "../workspace-navigation";
import styles from "./people.module.css";

export function WorkspaceScreen({ title, back, children }: {
  title: ReactNode;
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <main data-workspace-tools className="flex min-h-0 min-w-0 flex-1 flex-col bg-card">
      <header className={styles.header}>
        {back && (
          <Button asChild variant="ghost" className="size-11 lg:hidden">
            <Link href={back.href} aria-label={back.label} prefetch={false}>
              <ThemedArtwork path="/chat/back" size={20} />
            </Link>
          </Button>
        )}
        {title}
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{children}</div>
      {!back && <BottomWorkspaceNavigation className={styles.bottomNav} />}
    </main>
  );
}
