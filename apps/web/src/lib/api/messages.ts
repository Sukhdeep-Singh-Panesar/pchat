import { browserRequest } from "./browser";
import { isConversationMessage, isMessageHistoryPage } from "./contracts";
import { encodeResourceId, type ApiRead } from "./transport";

export function messageHistoryKey(conversationId: string) {
  return ["conversations", conversationId, "messages"] as const;
}

export function getConversationMessages(
  read: ApiRead,
  conversationId: string,
  before?: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams();
  if (before) query.set("before", before);
  return read(`/conversations/${encodeResourceId(conversationId)}/messages`, isMessageHistoryPage, {
    query,
    signal,
  });
}

export function sendConversationMessage(
  conversationId: string,
  content: string,
  clientMessageId: string,
  signal?: AbortSignal,
) {
  return browserRequest(`/conversations/${encodeResourceId(conversationId)}/messages`, isConversationMessage, {
    method: "POST",
    json: { content, clientMessageId },
    signal,
  });
}
