"use client";

import { useParams } from "next/navigation";
import { useState } from "react";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import { ConversationItem } from "./conversation-item";
import { ConversationSearch } from "./conversation-search";
import { demoConversations } from "./demo-conversations";
import styles from "./workspace.module.css";

export function ConversationSidebar() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const visible = demoConversations.filter(({ participant, presentation }) =>
    [participant.name, participant.username, presentation.preview].some((value) => value.toLowerCase().includes(query)),
  );

  return (
    <section aria-labelledby="messages-heading" className={styles.sidebarBody}>
      <header className="flex shrink-0 items-center justify-between gap-3">
        <h1 id="messages-heading" className={styles.messagesHeading}>Messages</h1>
        <Button
          type="button" variant="ghost" size="icon" aria-disabled="true"
          aria-label="New conversation (unavailable in demo)" title="New conversation is unavailable in demo"
          className="size-11 cursor-not-allowed rounded-md"
        >
          <ThemedArtwork path="/chat/plus" size={20} />
        </Button>
      </header>
      <ConversationSearch value={search} onChange={setSearch} />
      <div className={styles.conversationScroll}>
        {visible.length ? (
          <ul aria-label="Demo conversations" className={styles.conversationList}>
            {visible.map((conversation) => (
              <ConversationItem key={conversation.id} conversation={conversation} selected={conversation.id === conversationId} />
            ))}
          </ul>
        ) : (
          <p role="status" className="px-3 py-5 text-sm text-muted-foreground">No conversations found.</p>
        )}
      </div>
      <footer className={styles.sidebarFooter}>
        <span>Simple. Personal. Connected.</span>
        <span>Demo data</span>
      </footer>
    </section>
  );
}
