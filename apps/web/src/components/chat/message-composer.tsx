"use client";

import { useId, useState } from "react";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import styles from "./message-workspace.module.css";

export function MessageComposer() {
  const [draft, setDraft] = useState("");
  const hintId = useId();

  return (
    <div className={styles.dock}>
      <div className={styles.composer}>
        <textarea
          aria-label="Message"
          aria-describedby={hintId}
          className={styles.draft}
          placeholder="Write a message…"
          rows={1}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button
          type="button"
          disabled
          aria-label="Send message"
          className="size-11 shrink-0 rounded-md disabled:opacity-100"
        >
          <ThemedArtwork path="/chat/send" size={24} />
        </Button>
      </div>
      <p id={hintId} className="mt-2 text-xs leading-[18px] text-muted-foreground">Sending messages isn’t available yet.</p>
    </div>
  );
}
