"use client";

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef } from "react";

import type { ConversationMessage, ConversationParticipant, MessageHistoryPage } from "@/lib/api/contracts";
import { browserRequest } from "@/lib/api/browser";
import { ApiError } from "@/lib/api/errors";
import { getConversationMessages, messageHistoryKey } from "@/lib/api/messages";

import { MessageComposer } from "./message-composer";
import { MessageList } from "./message-list";

function chronologicalMessages(pages: readonly MessageHistoryPage[]): ConversationMessage[] {
  const unique = new Map<string, ConversationMessage>();
  for (const page of pages) {
    for (const message of page.messages) unique.set(message.id, message);
  }
  return [...unique.values()].sort((first, second) =>
    first.createdAt.localeCompare(second.createdAt) || first.id.localeCompare(second.id),
  );
}

function messageError(error: unknown) {
  if (error instanceof ApiError) return error.message;
  return "PChat couldn’t load this message history.";
}

export function MessageThread({ conversationId, participant, viewerId }: {
  conversationId: string;
  participant: ConversationParticipant;
  viewerId: string;
}) {
  const queryClient = useQueryClient();
  const historyRef = useRef<HTMLElement>(null);
  const previousScroll = useRef<{ height: number; top: number; pageCount: number } | null>(null);
  const lastMessageId = useRef<string | undefined>(undefined);
  const queryKey = messageHistoryKey(conversationId);
  const history = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => getConversationMessages(browserRequest, conversationId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    retry: false,
    networkMode: "always",
  });

  const messages = chronologicalMessages(history.data?.pages ?? []);
  const pageCount = history.data?.pages.length;
  const latestId = messages.at(-1)?.id;
  const error = history.isError ? messageError(history.error) : undefined;

  useEffect(() => {
    if (history.error instanceof ApiError && history.error.kind === "unauthenticated") {
      queryClient.clear();
      window.location.replace("/login");
    }
  }, [history.error, queryClient]);

  useLayoutEffect(() => {
    const element = historyRef.current;
    const previous = previousScroll.current;
    if (element && previous && !history.isFetchingNextPage) {
      if (pageCount && pageCount > previous.pageCount) {
        element.scrollTop = previous.top + element.scrollHeight - previous.height;
      }
      previousScroll.current = null;
    }
  }, [pageCount, history.isFetchingNextPage]);

  useLayoutEffect(() => {
    if (history.isPending || latestId === lastMessageId.current) return;
    lastMessageId.current = latestId;
    const element = historyRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [history.isPending, latestId]);

  function loadOlder() {
    const element = historyRef.current;
    if (element && history.data) {
      previousScroll.current = {
        height: element.scrollHeight,
        top: element.scrollTop,
        pageCount: history.data.pages.length,
      };
    }
    void history.fetchNextPage().then((result) => {
      if (result.isError) previousScroll.current = null;
    });
  }

  return (
    <>
      <MessageList
        historyRef={historyRef}
        messages={messages}
        participant={participant}
        viewerId={viewerId}
        isLoading={history.isPending}
        error={error}
        onRetry={() => void history.refetch()}
        hasOlderMessages={Boolean(history.hasNextPage && !history.isError)}
        isLoadingOlder={history.isFetchingNextPage}
        onLoadOlder={loadOlder}
      />
      <MessageComposer key={conversationId} conversationId={conversationId} />
    </>
  );
}
