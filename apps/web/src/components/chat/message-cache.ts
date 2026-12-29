
import {
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";

import type {
  ConversationMessage,
  MessageHistoryPage,
} from "@/lib/api/contracts";

import { conversationListKey } from "@/lib/api/conversations";
import { messageHistoryKey } from "@/lib/api/messages";

type CachedHistory = InfiniteData<
    MessageHistoryPage,
    string | undefined
>;

export function cacheSentMessage(
    queryClient: QueryClient,
    conversationId: string,
    message: ConversationMessage,
) {
  if (message.conversationId !== conversationId) return;

  const queryKey = messageHistoryKey(conversationId);

  queryClient.setQueryData<CachedHistory>(
      queryKey,
      (current) => {
        if (!current || current.pages.length === 0) {
          return current;
        }

        const exists = current.pages.some((page) =>
            page.messages.some((item) => item.id === message.id),
        );

          if (exists) return current;

          const oldestPage = current.pages[current.pages.length - 1];
          const oldestMessage = oldestPage.messages[0];

          if (
              oldestPage.nextCursor &&
              oldestMessage &&
              (
                  message.createdAt.localeCompare(oldestMessage.createdAt) ||
                  message.id.localeCompare(oldestMessage.id)
              ) < 0
          ) {
              return current;
          }

          const pages = [...current.pages];
        pages[0] = {
          ...pages[0],
          messages: [...pages[0].messages, message].sort(
              (a, b) =>
                  a.createdAt.localeCompare(b.createdAt) ||
                  a.id.localeCompare(b.id),
          ),
        };

        return { ...current, pages };
      },
  );

    if (
        queryClient.getQueryState(queryKey)?.fetchStatus === "fetching"
    ) {
        void queryClient.cancelQueries(
            { queryKey, exact: true },
            { revert: false },
        ).then(() =>
            queryClient.invalidateQueries({
                queryKey,
                exact: true,
            }),
        );
    }

  void queryClient.invalidateQueries({
    queryKey: conversationListKey,
    exact: true,
  });
}
