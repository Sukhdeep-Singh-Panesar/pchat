"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import type { DemoPerson } from "./demo-people";
import { PeopleSearch } from "./people-search";
import styles from "./people.module.css";

export function ConversationPicker({ people }: { people: readonly DemoPerson[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function dismiss() {
    router.replace("/chat");
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="picker-heading"
      className={styles.picker}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
    >
      <div className="-ml-2 mb-6 flex items-center gap-2 lg:ml-0 lg:mb-5 lg:justify-between">
        <Button type="button" variant="ghost" className="size-11 lg:order-last" aria-label="Close new conversation" onClick={dismiss}>
          <span className="lg:hidden"><ThemedArtwork path="/chat/back" size={20} /></span>
          <span className="hidden lg:block"><ThemedArtwork path="/chat/close" size={20} /></span>
        </Button>
        <h1 id="picker-heading" className="font-medium lg:text-xl lg:font-semibold">New conversation</h1>
      </div>
      <p className="mb-5 hidden text-sm text-muted-foreground lg:block">Find someone by name or public username.</p>
      <PeopleSearch people={people} picker />
    </dialog>
  );
}
