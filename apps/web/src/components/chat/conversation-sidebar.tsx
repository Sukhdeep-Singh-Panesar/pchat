"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Button } from "@/components/ui/button";

import { ConversationItem } from "./conversation-item";
import { ConversationSearch } from "./conversation-search";
import { browserRequest } from "@/lib/api/browser";
import { conversationListKey, listConversations } from "@/lib/api/conversations";
import { ApiError } from "@/lib/api/errors";
import styles from "./workspace.module.css";

export function ConversationSidebar({ viewerId }: { viewerId: string }) {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: conversationListKey,
    queryFn: ({ signal }) => listConversations(browserRequest, signal),
    retry: false,
    networkMode: "always",
  });
  const error = list.error instanceof ApiError ? list.error : null;

  useEffect(() => {
    if (error?.kind === "unauthenticated") {
      queryClient.clear();
      window.location.replace("/login");
    }
  }, [error, queryClient]);

  const query = search.trim().replace(/^@/, "").toLowerCase();
  const visible = list.data?.filter(({ participant }) =>
    [participant.name, participant.username].some((value) => value.toLowerCase().includes(query)),
  ) ?? [];

  return (
    <section aria-labelledby="messages-heading" className={styles.sidebarBody}>
      <header className="flex shrink-0 items-center justify-between gap-3">
        <h1 id="messages-heading" className={styles.messagesHeading}>Messages</h1>
        <Button asChild variant="ghost" size="icon" className="size-11 rounded-md">
          <Link href="/chat/new" prefetch={false} aria-label="New conversation">
            <ThemedArtwork path="/chat/plus" size={20} />
          </Link>
        </Button>
      </header>
      <ConversationSearch value={search} onChange={setSearch} />
      <div className={styles.conversationScroll}>
        {list.isPending ? (
          <p role="status" className="px-3 py-5 text-sm text-muted-foreground">Loading conversations…</p>
        ) : list.isError ? (
          <div className="grid justify-items-start gap-3 px-3 py-5">
            <p role="alert" className="text-sm text-destructive">{error?.message ?? "Couldn’t load conversations."}</p>
            {error?.kind !== "unauthenticated" && (
              <Button type="button" variant="outline" onClick={() => void list.refetch()}>Retry conversations</Button>
            )}
          </div>
        ) : visible.length ? (
          <ul aria-label="Conversations" className={styles.conversationList}>
            {visible.map((conversation) => (
              <ConversationItem key={conversation.id} conversation={conversation} viewerId={viewerId} selected={conversation.id === conversationId} />
            ))}
          </ul>
        ) : (
          <p role="status" className="px-3 py-5 text-sm text-muted-foreground">{list.data?.length ? "No conversations found." : "No conversations yet."}</p>
        )}
      </div>
      <footer className={styles.sidebarFooter}>
        <span>Simple. Personal. Connected.</span>
      </footer>
    </section>
  );
}
