import { type InfiniteData, type QueryClient } from "@tanstack/react-query";

import type { ConversationMessage, MessageHistoryPage } from "@/lib/api/contracts";
import { conversationListKey } from "@/lib/api/conversations";
import { messageHistoryKey } from "@/lib/api/messages";

type CachedHistory = InfiniteData<MessageHistoryPage, string | undefined>;

export function cacheSentMessage(queryClient: QueryClient, conversationId: string, message: ConversationMessage) {
  const queryKey = messageHistoryKey(conversationId);
  queryClient.setQueryData<CachedHistory>(queryKey, (current) => {
    if (!current) {
      return { pages: [{ messages: [message], nextCursor: null }], pageParams: [undefined] };
    }

    const known = new Set<string>([message.id]);
    const pages = current.pages.map((page) => ({
      ...page,
      messages: page.messages.filter((item) => {
        if (known.has(item.id)) return false;
        known.add(item.id);
        return true;
      }),
    }));
    const first = pages[0] ?? { messages: [], nextCursor: null };
    const newestPageMessages = [...first.messages, message]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .slice(-30);
    pages[0] = {
      ...first,
      messages: newestPageMessages,
      nextCursor: first.nextCursor && newestPageMessages.length ? newestPageMessages[0].id : first.nextCursor,
    };
    return { ...current, pages };
  });
  void queryClient.invalidateQueries({ queryKey, exact: true });
  void queryClient.invalidateQueries({ queryKey: conversationListKey, exact: true });
}
